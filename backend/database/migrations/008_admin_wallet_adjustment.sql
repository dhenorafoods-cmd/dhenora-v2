-- Safe admin wallet adjustments with row locking and an audit transaction.
-- Run after migrations 001-007. Access is only through the authenticated Render API.
create or replace function public.admin_adjust_customer_wallet(
  p_customer_id uuid,
  p_type text,
  p_amount numeric,
  p_reason text
) returns table(customer_id uuid, wallet_balance numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(12,2);
  v_pending numeric(12,2);
  v_reason text;
begin
  if p_type not in ('credit', 'debit') then raise exception 'invalid adjustment type'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then raise exception 'invalid adjustment amount'; end if;
  v_reason := left(btrim(coalesce(p_reason, '')), 250);
  if length(v_reason) < 3 then raise exception 'enter an adjustment reason'; end if;

  select c.wallet_balance into v_balance
  from public.customers c where c.id = p_customer_id for update;
  if not found then raise exception 'customer not found'; end if;

  select coalesce(sum(w.amount), 0) into v_pending
  from public.withdrawal_requests w
  where w.customer_id = p_customer_id and w.status = 'Pending';

  if p_type = 'debit' then
    if v_balance - v_pending < p_amount then
      raise exception 'wallet balance is reserved or insufficient';
    end if;
    update public.customers set wallet_balance = wallet_balance - p_amount, updated_at = now()
    where id = p_customer_id returning wallet_balance into v_balance;
  else
    update public.customers set wallet_balance = wallet_balance + p_amount, updated_at = now()
    where id = p_customer_id returning wallet_balance into v_balance;
  end if;

  insert into public.wallet_transactions(customer_id, type, amount, reason)
  values (p_customer_id, p_type, p_amount, v_reason);

  return query select p_customer_id, v_balance;
end;
$$;

revoke all on function public.admin_adjust_customer_wallet(uuid, text, numeric, text) from public, anon, authenticated;
grant execute on function public.admin_adjust_customer_wallet(uuid, text, numeric, text) to service_role;
