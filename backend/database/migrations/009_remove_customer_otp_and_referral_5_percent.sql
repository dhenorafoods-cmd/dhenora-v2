-- DHENORA customer OTP removal and server-enforced 5% referral rewards.
-- Run after migrations 001-008. Existing order reward amounts are preserved;
-- new orders use 5% of the same order total, rounded to the nearest rupee, with no per-order cap.

-- Customer authentication is password-based; remove legacy OTP storage/flags.
drop table if exists public.otp_codes;
alter table public.customers drop column if exists phone_verified;

-- Recreate the transactional order function so the database computes the reward itself.
create or replace function public.create_dhenora_order(
  p_order_id text,
  p_customer_id uuid,
  p_customer_phone text,
  p_payment_method text,
  p_paid boolean,
  p_total numeric,
  p_referred_by text,
  p_referral_reward_amount numeric,
  p_order_data jsonb,
  p_wallet_used numeric
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_products jsonb;
  v_item jsonb;
  v_ordinality bigint;
  v_stock integer;
  v_qty integer;
  v_wallet numeric(12,2);
  v_pending numeric(12,2);
  v_referral_reward numeric(12,2);
  v_order_data jsonb;
begin
  if exists (select 1 from public.orders where order_id = p_order_id) then
    raise exception 'duplicate order';
  end if;

  select value into v_products
    from public.store_state
    where key = 'products'
    for update;
  if v_products is null or jsonb_typeof(v_products) <> 'array' then
    raise exception 'product catalogue missing';
  end if;

  for v_item in select value from jsonb_array_elements(p_order_data->'items') loop
    v_qty := (v_item->>'qty')::integer;
    select ordinality, (value->>'stock')::integer
      into v_ordinality, v_stock
      from jsonb_array_elements(v_products) with ordinality as products(value, ordinality)
      where value->>'id' = v_item->>'id'
      limit 1;
    if v_ordinality is null then
      raise exception 'product not found';
    end if;
    if coalesce(v_stock, 0) < v_qty then
      raise exception 'insufficient stock';
    end if;
    v_products := jsonb_set(
      v_products,
      array[(v_ordinality - 1)::text, 'stock'],
      to_jsonb(v_stock - v_qty),
      false
    );
    v_ordinality := null;
    v_stock := null;
  end loop;

  if coalesce(p_wallet_used, 0) > 0 then
    if p_customer_id is null then raise exception 'wallet requires customer sign-in'; end if;
    -- Pending withdrawals reserve wallet value until an admin records the actual transfer.
    select wallet_balance into v_wallet
      from public.customers where id = p_customer_id for update;
    if not found then raise exception 'customer not found'; end if;
    select coalesce(sum(amount), 0) into v_pending
      from public.withdrawal_requests
      where customer_id = p_customer_id and status = 'Pending';
    if p_wallet_used > v_wallet - v_pending then raise exception 'wallet balance insufficient'; end if;
    update public.customers
      set wallet_balance = wallet_balance - p_wallet_used, updated_at = now()
      where id = p_customer_id and wallet_balance >= p_wallet_used;
    if not found then raise exception 'wallet balance insufficient'; end if;
    insert into public.wallet_transactions(customer_id, type, amount, reason, order_id)
      values (p_customer_id, 'debit', p_wallet_used, 'Used on order ' || p_order_id, p_order_id);
  end if;

  update public.store_state set value = v_products, updated_at = now() where key = 'products';

  -- Reward is calculated in the database, never trusted from browser input. Keep the
  -- existing total basis and nearest-rupee rounding; no per-order cap. Monthly cap is enforced by migration 010 at delivery.
  v_referral_reward := case
    when p_referred_by is not null and btrim(p_referred_by) <> ''
      then round(greatest(coalesce(p_total, 0), 0) * 0.05, 0)
    else 0
  end;
  v_order_data := jsonb_set(
    jsonb_set(coalesce(p_order_data, '{}'::jsonb), '{referrerRewardPct}', to_jsonb(case when p_referred_by is not null and btrim(p_referred_by) <> '' then 5 else 0 end), true),
    '{referrerRewardAmount}', to_jsonb(v_referral_reward), true
  );

  insert into public.orders(
    order_id, customer_id, customer_phone, status, payment_method, paid,
    total, referred_by, referral_reward_amount, referral_credited, order_data
  ) values (
    p_order_id, p_customer_id, p_customer_phone, 'Confirmed', p_payment_method, p_paid,
    p_total, p_referred_by, v_referral_reward, false, v_order_data
  );
end;
$$;

-- SECURITY DEFINER functions must be callable only by the Render service-role client.
revoke all on function public.create_dhenora_order(text,uuid,text,text,boolean,numeric,text,numeric,jsonb,numeric) from public, anon, authenticated;
grant execute on function public.create_dhenora_order(text,uuid,text,text,boolean,numeric,text,numeric,jsonb,numeric) to service_role;
