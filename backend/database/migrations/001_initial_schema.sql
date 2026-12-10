-- Dhenora production schema. Run this in Supabase SQL Editor or with Supabase CLI.
create extension if not exists pgcrypto;

create table if not exists public.store_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone varchar(10) not null unique,
  email text unique,
  password_hash text,
  referral_code text not null unique,
  referred_by text,
  wallet_balance numeric(12,2) not null default 0 check (wallet_balance >= 0),
  is_plus boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_email_idx on public.customers (lower(email));
create index if not exists customers_referral_code_idx on public.customers (referral_code);

create table if not exists public.orders (
  order_id varchar(50) primary key,
  customer_id uuid references public.customers(id) on delete set null,
  customer_phone varchar(10) not null,
  status text not null default 'Confirmed',
  payment_method text not null default 'COD',
  paid boolean not null default false,
  total numeric(12,2) not null check (total >= 0),
  referred_by text,
  referral_reward_amount numeric(12,2) not null default 0,
  referral_credited boolean not null default false,
  order_data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_phone_idx on public.orders (customer_phone, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

create table if not exists public.payment_sessions (
  order_id varchar(50) primary key,
  provider text not null default 'cashfree',
  payment_session_id text not null,
  status text not null default 'PENDING',
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR',
  provider_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  type text not null check (type in ('credit','debit')),
  amount numeric(12,2) not null check (amount > 0),
  reason text not null,
  order_id varchar(50),
  created_at timestamptz not null default now()
);
create index if not exists wallet_transactions_customer_idx on public.wallet_transactions (customer_id, created_at desc);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 200),
  method text not null check (method in ('UPI','BANK')),
  payout_details jsonb not null,
  status text not null default 'Pending' check (status in ('Pending','Approved','Transferred','Rejected')),
  utr text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists withdrawals_customer_idx on public.withdrawal_requests (customer_id, created_at desc);

-- Wallet reward is credited only after an admin marks the referred order Delivered.
create or replace function public.credit_referrer_on_delivery()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  referrer_id uuid;
begin
  if new.status = 'Delivered'
     and old.status is distinct from 'Delivered'
     and new.referral_credited = false
     and new.referred_by is not null
     and new.referral_reward_amount > 0 then
    select id into referrer_id from public.customers where referral_code = new.referred_by limit 1;
    if referrer_id is not null then
      update public.customers
        set wallet_balance = wallet_balance + new.referral_reward_amount,
            updated_at = now()
        where id = referrer_id;
      insert into public.wallet_transactions(customer_id, type, amount, reason, order_id)
        values (referrer_id, 'credit', new.referral_reward_amount, 'Referral reward for delivered order ' || new.order_id, new.order_id);
      update public.orders
        set referral_credited = true,
            order_data = jsonb_set(order_data, '{referralCredited}', 'true'::jsonb, true),
            updated_at = now()
        where order_id = new.order_id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.credit_referrer_on_delivery() from public, anon, authenticated;

drop trigger if exists orders_credit_referrer_after_delivery on public.orders;
create trigger orders_credit_referrer_after_delivery
after update of status on public.orders
for each row execute function public.credit_referrer_on_delivery();

-- Tables are accessed by the Render service-role key only. Do not add anon policies.
alter table public.store_state enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.payment_sessions enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.withdrawal_requests enable row level security;

-- Create an order, reserve stock, and debit used wallet value in one database transaction.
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
  -- existing total basis, nearest-rupee rounding, ₹50 cap and delivery-only credit.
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


-- Reserve a pending withdrawal atomically so concurrent requests cannot exceed wallet balance.
create or replace function public.create_dhenora_withdrawal(
  p_customer_id uuid,
  p_amount numeric,
  p_method text,
  p_payout_details jsonb
) returns table(id uuid, amount numeric, method text, status text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet numeric(12,2);
  v_pending numeric(12,2);
begin
  if p_amount < 200 or p_amount > 100000 or p_method not in ('UPI','BANK') then
    raise exception 'invalid withdrawal details';
  end if;
  select wallet_balance into v_wallet from public.customers where customers.id = p_customer_id for update;
  if not found then raise exception 'customer not found'; end if;
  select coalesce(sum(w.amount), 0) into v_pending
    from public.withdrawal_requests w
    where w.customer_id = p_customer_id and w.status = 'Pending';
  if p_amount > v_wallet - v_pending then raise exception 'insufficient wallet balance'; end if;
  return query
    insert into public.withdrawal_requests(customer_id, amount, method, payout_details, status)
    values (p_customer_id, p_amount, p_method, p_payout_details, 'Pending')
    returning withdrawal_requests.id, withdrawal_requests.amount, withdrawal_requests.method,
      withdrawal_requests.status, withdrawal_requests.created_at;
end;
$$;

-- Record the real-world UPI/bank transfer and wallet debit in a single transaction.
create or replace function public.complete_dhenora_withdrawal(
  p_withdrawal_id uuid,
  p_status text,
  p_utr text default ''
) returns table(id uuid, status text, utr text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_withdrawal public.withdrawal_requests%rowtype;
  v_wallet numeric(12,2);
begin
  if p_status not in ('Transferred','Rejected') then raise exception 'invalid withdrawal status'; end if;
  select * into v_withdrawal from public.withdrawal_requests
    where withdrawal_requests.id = p_withdrawal_id for update;
  if not found or v_withdrawal.status <> 'Pending' then raise exception 'withdrawal is not pending'; end if;
  if p_status = 'Transferred' then
    update public.customers
      set wallet_balance = wallet_balance - v_withdrawal.amount, updated_at = now()
      where customers.id = v_withdrawal.customer_id and wallet_balance >= v_withdrawal.amount
      returning wallet_balance into v_wallet;
    if not found then raise exception 'customer wallet balance is insufficient'; end if;
    insert into public.wallet_transactions(customer_id, type, amount, reason, order_id)
      values (v_withdrawal.customer_id, 'debit', v_withdrawal.amount,
        'Withdrawal transferred (' || v_withdrawal.method || ')', null);
  end if;
  return query
    update public.withdrawal_requests
      set status = p_status, utr = nullif(left(coalesce(p_utr, ''), 100), ''), updated_at = now()
      where withdrawal_requests.id = p_withdrawal_id
      returning withdrawal_requests.id, withdrawal_requests.status, withdrawal_requests.utr;
end;
$$;

revoke all on function public.create_dhenora_withdrawal(uuid,numeric,text,jsonb) from public, anon, authenticated;
grant execute on function public.create_dhenora_withdrawal(uuid,numeric,text,jsonb) to service_role;
revoke all on function public.complete_dhenora_withdrawal(uuid,text,text) from public, anon, authenticated;
grant execute on function public.complete_dhenora_withdrawal(uuid,text,text) to service_role;
revoke all on function public.create_dhenora_order(text,uuid,text,text,boolean,numeric,text,numeric,jsonb,numeric) from public, anon, authenticated;
grant execute on function public.create_dhenora_order(text,uuid,text,text,boolean,numeric,text,numeric,jsonb,numeric) to service_role;
