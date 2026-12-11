-- ============================================================================
-- DHENORA  |  SUPABASE-COMPLETE.sql  (V6)
-- One file that sets up the whole database. Safe to run again at any time.
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste this whole
-- file -> Run.  "Success. No rows returned" is the normal result.
--
-- What it does, in order:
--   PART 1  tables, functions, security rules (migrations 001-017 + seed)
--   PART 2  permissions so the Render API (service_role key) can read/write every
--           table, and the public anon key can touch nothing
--   PART 3  starter ghee catalogue (only fills products if still empty)
--   PART 4  checks (run results appear at the bottom: every row should say ok)
-- ============================================================================

-- ============================================================================
-- PART 1: TABLES, FUNCTIONS AND SECURITY RULES
-- ============================================================================
-- DHENORA: all migrations 001-013 + seed, in order. Paste into Supabase SQL Editor and Run.

-- ===== 001_initial_schema.sql =====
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

-- ===== 002_admin_mfa.sql =====
-- Single-owner DHENORA admin MFA settings. Secret values are AES-256-GCM encrypted by the API.
create table if not exists public.admin_security (
  id text primary key check (id = 'primary'),
  totp_secret_enc text,
  pending_secret_enc text,
  pending_email text,
  enabled_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.admin_security enable row level security;
-- No client policies: only the backend service-role client may access this table.
revoke all on public.admin_security from anon, authenticated;
grant all on public.admin_security to service_role;

-- ===== 003_customer_username_password_reset.sql =====
-- Customer usernames, consent record, and secure one-time password reset links.
-- Run this migration in Supabase SQL Editor before deploying the updated API.

alter table public.customers add column if not exists username varchar(24);
alter table public.customers add column if not exists accepted_terms boolean not null default false;
alter table public.customers add column if not exists accepted_terms_at timestamptz;

-- Existing customers may not have usernames yet. Backfill deterministic, unique values.
update public.customers
set username = lower('user_' || left(replace(id::text, '-', ''), 12))
where username is null or btrim(username) = '';

alter table public.customers alter column username set not null;
create unique index if not exists customers_username_lower_uidx on public.customers (lower(username));
create index if not exists customers_username_idx on public.customers (username);

create table if not exists public.password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  token_hash char(64) not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_reset_customer_idx on public.password_reset_tokens(customer_id, created_at desc);
alter table public.password_reset_tokens enable row level security;
revoke all on public.password_reset_tokens from anon, authenticated;

-- ===== 004_password_reset_whatsapp_admin_queue.sql =====
-- Admin-managed WhatsApp delivery for secure customer password reset links.
-- Run after migrations 001-003.
alter table public.password_reset_tokens
  add column if not exists reset_url_encrypted text,
  add column if not exists whatsapp_opened_at timestamptz,
  add column if not exists whatsapp_sent_at timestamptz,
  add column if not exists invalidated_at timestamptz;

create index if not exists password_reset_pending_idx
  on public.password_reset_tokens(created_at desc)
  where used_at is null;

-- Keep this table inaccessible to browser roles; the Render service role
-- accesses it only through authenticated customer/admin API routes.
alter table public.password_reset_tokens enable row level security;
revoke all on public.password_reset_tokens from anon, authenticated;

-- ===== 005_shadowfax_shipping.sql =====
-- Shadowfax forward-logistics shipment fields. Run after migrations 001-004.
alter table public.orders
  add column if not exists shipping_provider text,
  add column if not exists shipping_awb text,
  add column if not exists shipping_status text,
  add column if not exists shipping_data jsonb not null default '{}'::jsonb;

create unique index if not exists orders_shipping_awb_uidx
  on public.orders (shipping_awb)
  where shipping_awb is not null;

create index if not exists orders_shipping_status_idx
  on public.orders (shipping_provider, shipping_status, updated_at desc);

-- Bind Cashfree payment sessions to the exact server-priced cart that was checked out.
alter table public.payment_sessions
  add column if not exists customer_phone varchar(10),
  add column if not exists checkout_fingerprint text;

-- ===== 006_atomic_password_reset.sql =====
-- Atomically consume a one-time password-reset token and update the customer password.
-- Run after migrations 001-005.
create or replace function public.complete_dhenora_password_reset(
  p_token_hash text,
  p_password_hash text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer_id uuid;
begin
  if p_token_hash is null or length(p_token_hash) <> 64 or p_password_hash is null or length(p_password_hash) < 40 then
    raise exception 'invalid reset arguments';
  end if;

  select customer_id into v_customer_id
  from public.password_reset_tokens
  where token_hash = p_token_hash
    and used_at is null
    and invalidated_at is null
    and expires_at > now()
  for update;

  if not found then raise exception 'invalid or expired reset token'; end if;

  update public.password_reset_tokens
    set used_at = now()
    where token_hash = p_token_hash and used_at is null and invalidated_at is null;
  if not found then raise exception 'reset token already used'; end if;

  update public.customers
    set password_hash = p_password_hash, updated_at = now()
    where id = v_customer_id;
  if not found then raise exception 'customer account not found'; end if;
end;
$$;

revoke all on function public.complete_dhenora_password_reset(text, text) from public, anon, authenticated;
grant execute on function public.complete_dhenora_password_reset(text, text) to service_role;

-- ===== 007_shadowfax_webhook_events.sql =====
-- Store idempotency keys for account-configured Shadowfax forward callbacks.
-- Run after migration 006.
create table if not exists public.shadowfax_webhook_events (
  event_key char(64) primary key,
  order_id varchar(50) not null references public.orders(order_id) on delete cascade,
  awb_number text,
  status_id text,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  received_at timestamptz not null default now()
);
create index if not exists shadowfax_webhook_order_idx
  on public.shadowfax_webhook_events(order_id, received_at desc);
alter table public.shadowfax_webhook_events enable row level security;
revoke all on public.shadowfax_webhook_events from anon, authenticated;
grant all on public.shadowfax_webhook_events to service_role;

-- ===== 008_admin_wallet_adjustment.sql =====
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

-- ===== 009_remove_customer_otp_and_referral_5_percent.sql =====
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

-- ===== 010_referral_monthly_cap_20000.sql =====
-- DHENORA referral programme: 5% per eligible order, no per-order cap,
-- maximum total referral wallet credits of INR 20,000 per referrer per calendar month.
-- Month boundaries use Asia/Kolkata. The cap is applied at delivery/credit time.
-- Any amount above the remaining monthly cap is not carried forward.

alter table public.orders
  add column if not exists referral_reward_credited_amount numeric(12,2) not null default 0;

-- Recreate the order RPC as well, so an already-migrated database removes the old per-order cap.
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

create or replace function public.credit_referrer_on_delivery()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  referrer_id uuid;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_month_earned numeric(12,2);
  v_month_remaining numeric(12,2);
  v_credit_amount numeric(12,2);
  v_order_data jsonb;
begin
  if new.status = 'Delivered'
     and old.status is distinct from 'Delivered'
     and new.referral_credited = false
     and new.referred_by is not null
     and new.referral_reward_amount > 0 then

    -- Lock the referrer row to serialize simultaneous deliveries for this account.
    select id into referrer_id
      from public.customers
      where referral_code = new.referred_by
      for update;

    if referrer_id is not null then
      v_month_start := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
      v_month_end := v_month_start + interval '1 month';

      select coalesce(sum(amount), 0)
        into v_month_earned
        from public.wallet_transactions
        where customer_id = referrer_id
          and type = 'credit'
          and reason like 'Referral reward for delivered order %'
          and created_at >= v_month_start
          and created_at < v_month_end;

      v_month_remaining := greatest(20000::numeric - v_month_earned, 0);
      v_credit_amount := least(new.referral_reward_amount, v_month_remaining);

      if v_credit_amount > 0 then
        update public.customers
          set wallet_balance = wallet_balance + v_credit_amount, updated_at = now()
          where id = referrer_id;
        insert into public.wallet_transactions(customer_id, type, amount, reason, order_id)
          values (referrer_id, 'credit', v_credit_amount,
                  'Referral reward for delivered order ' || new.order_id, new.order_id);
      end if;

      v_order_data := jsonb_set(
        jsonb_set(
          jsonb_set(coalesce(new.order_data, '{}'::jsonb), '{referralCredited}', 'true'::jsonb, true),
          '{referrerRewardCreditedAmount}', to_jsonb(v_credit_amount), true),
        '{referralMonthlyCapReached}', to_jsonb(v_credit_amount < new.referral_reward_amount), true);

      update public.orders
        set referral_credited = true,
            referral_reward_credited_amount = v_credit_amount,
            order_data = v_order_data,
            updated_at = now()
        where order_id = new.order_id;
    else
      -- Invalid/deleted referral code: mark the delivery as processed with zero credit.
      update public.orders
        set referral_credited = true,
            referral_reward_credited_amount = 0,
            order_data = jsonb_set(coalesce(new.order_data, '{}'::jsonb), '{referralCredited}', 'true'::jsonb, true),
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

-- ===== 011_referral_reporting.sql =====
-- Referral reporting index. Referral dashboards query orders by the referrer's code.
create index if not exists orders_referred_by_created_at_idx
  on public.orders (referred_by, created_at desc)
  where referred_by is not null;

-- ===== 012_customer_sessions.sql =====
-- DHENORA V2: revocable customer sessions. Apply after migrations 001-011.
create table if not exists public.user_sessions (
  id uuid primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  device_label text,
  ip_hash text,
  user_agent text
);
create index if not exists user_sessions_customer_active_idx
  on public.user_sessions(customer_id, expires_at desc) where revoked_at is null;
alter table public.user_sessions enable row level security;
revoke all on public.user_sessions from anon, authenticated;
grant all on public.user_sessions to service_role;

-- ===== 013_v2_operations.sql =====
-- DHENORA V2 additive operations migration.
-- Apply only after confirming migrations 001-012 are already applied in STAGING.
create extension if not exists pgcrypto;

-- Admin MFA storage required by /api/admin/login and /api/admin/mfa/*.
-- Backend accesses this table with the Supabase service-role key only.
create table if not exists public.admin_security (
  id text primary key check (id = 'primary'),
  totp_secret_enc text,
  pending_secret_enc text,
  pending_email text,
  enabled_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.admin_security enable row level security;
revoke all on public.admin_security from anon, authenticated;
grant all on public.admin_security to service_role;

create table if not exists public.wallet_credit_lots (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  source_transaction_id uuid not null unique references public.wallet_transactions(id) on delete cascade,
  original_amount numeric(12,2) not null check (original_amount > 0),
  remaining_amount numeric(12,2) not null check (remaining_amount >= 0),
  credited_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active','partial','used','expired'))
);
create index if not exists wallet_credit_lots_spend_idx
  on public.wallet_credit_lots(customer_id, expires_at, credited_at) where remaining_amount > 0;

create or replace function public.dhenora_wallet_transaction_to_lot()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  left_to_debit numeric(12,2);
  lot record;
  take_amount numeric(12,2);
begin
  if new.type = 'credit' then
    insert into public.wallet_credit_lots(customer_id, source_transaction_id, original_amount, remaining_amount, credited_at, expires_at)
    values(new.customer_id, new.id, new.amount, new.amount, new.created_at, new.created_at + interval '12 months')
    on conflict (source_transaction_id) do nothing;
  elsif new.type = 'debit' and new.reason not like 'Expired wallet credit%' then
    left_to_debit := new.amount;
    for lot in
      select id, remaining_amount from public.wallet_credit_lots
      where customer_id = new.customer_id and remaining_amount > 0 and expires_at > now()
      order by expires_at, credited_at for update
    loop
      exit when left_to_debit <= 0;
      take_amount := least(left_to_debit, lot.remaining_amount);
      update public.wallet_credit_lots
        set remaining_amount = remaining_amount - take_amount,
            status = case when remaining_amount - take_amount <= 0 then 'used' else 'partial' end
        where id = lot.id;
      left_to_debit := left_to_debit - take_amount;
    end loop;
    if left_to_debit > 0.009 then
      raise exception 'wallet credit lots insufficient or expired';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_dhenora_wallet_lots on public.wallet_transactions;
create trigger trg_dhenora_wallet_lots after insert on public.wallet_transactions
for each row execute function public.dhenora_wallet_transaction_to_lot();

-- Backfill historical credits, then consume historical debits FIFO so existing
-- wallet balances retain their original credit dates and 12-month expiry clocks.
insert into public.wallet_credit_lots(customer_id,source_transaction_id,original_amount,remaining_amount,credited_at,expires_at)
select customer_id,id,amount,amount,created_at,created_at + interval '12 months'
from public.wallet_transactions where type='credit'
on conflict(source_transaction_id) do nothing;

do $$
declare tx record; lot record; remaining numeric(12,2); take_amount numeric(12,2);
begin
  for tx in select customer_id,amount from public.wallet_transactions
    where type='debit' and reason not like 'Expired wallet credit%' order by created_at,id
  loop
    remaining := tx.amount;
    for lot in select id,remaining_amount from public.wallet_credit_lots
      where customer_id=tx.customer_id and remaining_amount>0
      order by expires_at,credited_at for update
    loop
      exit when remaining <= 0;
      take_amount := least(remaining,lot.remaining_amount);
      update public.wallet_credit_lots set remaining_amount=remaining_amount-take_amount,
        status=case when remaining_amount-take_amount<=0 then 'used' else 'partial' end where id=lot.id;
      remaining := remaining-take_amount;
    end loop;
  end loop;
end $$;

create or replace function public.expire_dhenora_wallet_credits()
returns integer language plpgsql security definer set search_path=public as $$
declare lot record; expired_total numeric(12,2); count_expired integer := 0;
begin
  for lot in
    select id, customer_id, remaining_amount
    from public.wallet_credit_lots
    where remaining_amount > 0 and expires_at <= now()
    order by expires_at for update skip locked
  loop
    expired_total := lot.remaining_amount;
    update public.wallet_credit_lots set remaining_amount=0, status='expired' where id=lot.id;
    if expired_total > 0 then
      update public.customers
        set wallet_balance = greatest(0, coalesce(wallet_balance,0) - expired_total)
        where id=lot.customer_id;
      insert into public.wallet_transactions(customer_id,type,amount,reason)
      values(lot.customer_id,'debit',expired_total,'Expired wallet credit lot ' || lot.id::text);
      count_expired := count_expired + 1;
    end if;
  end loop;
  return count_expired;
end $$;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_phone varchar(10) not null,
  subject text not null,
  category text not null default 'General',
  status text not null default 'Open' check(status in ('Open','In progress','Resolved','Closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_role text not null check(sender_role in ('customer','admin')),
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists support_tickets_customer_idx on public.support_tickets(customer_id,created_at desc);
create index if not exists support_messages_ticket_idx on public.support_messages(ticket_id,created_at);

create table if not exists public.product_batches (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  batch_number text not null unique,
  supplier text,
  manufacturing_date date,
  packed_date date,
  best_before_date date,
  quantity_received integer not null default 0 check(quantity_received >= 0),
  quantity_available integer not null default 0 check(quantity_available >= 0),
  quality_document_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(best_before_date is null or manufacturing_date is null or best_before_date >= manufacturing_date)
);
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  batch_id uuid references public.product_batches(id) on delete set null,
  movement_type text not null,
  quantity integer not null check(quantity <> 0),
  reference text,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists product_batches_fefo_idx on public.product_batches(product_id,best_before_date) where quantity_available > 0;

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id varchar(50) not null references public.orders(order_id),
  provider text not null default 'cashfree',
  provider_refund_id text unique,
  idempotency_key text not null unique,
  amount numeric(12,2) not null check(amount > 0),
  status text not null default 'REQUESTED' check(status in ('REQUESTED','PENDING','SUCCESS','FAILED')),
  reason text,
  provider_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists refunds_order_idx on public.refunds(order_id,created_at desc);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id varchar(50) not null unique references public.orders(order_id),
  invoice_number text not null unique,
  financial_year text not null,
  invoice_data jsonb not null,
  status text not null default 'ISSUED' check(status in ('ISSUED','CANCELLED','CREDIT_NOTE')),
  created_at timestamptz not null default now()
);
create table if not exists public.invoice_sequences (
  financial_year text primary key,
  last_number bigint not null default 0
);

create table if not exists public.notification_events (
  id uuid primary key default gen_random_uuid(),
  order_id varchar(50),
  customer_id uuid references public.customers(id) on delete set null,
  channel text not null check(channel in ('email','whatsapp','in_app')),
  event_type text not null,
  destination text,
  status text not null default 'queued' check(status in ('queued','sent','failed','skipped')),
  provider_message_id text,
  error_message text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_role text not null,
  actor_id text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.wallet_credit_lots enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.product_batches enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.refunds enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_sequences enable row level security;
alter table public.notification_events enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.wallet_credit_lots, public.support_tickets, public.support_messages,
 public.product_batches, public.inventory_movements, public.refunds, public.invoices,
 public.invoice_sequences, public.notification_events, public.audit_logs from anon, authenticated;
grant all on public.wallet_credit_lots, public.support_tickets, public.support_messages,
 public.product_batches, public.inventory_movements, public.refunds, public.invoices,
 public.invoice_sequences, public.notification_events, public.audit_logs to service_role;


-- Refund reconciliation: wallet-funded value is returned to wallet only after the
-- Cashfree portion is confirmed successful. A unique refund reference prevents double credit.
alter table public.wallet_transactions add column if not exists refund_id uuid;
create unique index if not exists wallet_transactions_refund_unique
  on public.wallet_transactions(refund_id) where refund_id is not null;
alter table public.refunds add column if not exists cashfree_refund_amount numeric(12,2) not null default 0;
alter table public.refunds add column if not exists wallet_credit_amount numeric(12,2) not null default 0;
alter table public.refunds add column if not exists wallet_credited_at timestamptz;

create or replace function public.credit_dhenora_refund_wallet(p_customer_id uuid, p_amount numeric, p_refund_id uuid, p_order_id varchar)
returns boolean language plpgsql security definer set search_path=public as $$
declare inserted_id uuid;
begin
  if p_amount <= 0 then return false; end if;
  insert into public.wallet_transactions(customer_id,type,amount,reason,order_id,refund_id)
  values(p_customer_id,'credit',p_amount,'Refund wallet credit for order ' || p_order_id,p_order_id,p_refund_id)
  on conflict (refund_id) where refund_id is not null do nothing
  returning id into inserted_id;
  if inserted_id is null then return false; end if;
  update public.customers set wallet_balance = coalesce(wallet_balance,0) + p_amount where id=p_customer_id;
  return true;
end $$;

create or replace function public.next_dhenora_invoice_number(p_financial_year text)
returns text language plpgsql security definer set search_path=public as $$
declare next_no bigint;
begin
  insert into public.invoice_sequences(financial_year,last_number) values(p_financial_year,1)
  on conflict(financial_year) do update set last_number=public.invoice_sequences.last_number+1
  returning last_number into next_no;
  return 'DHN/' || p_financial_year || '/' || lpad(next_no::text,6,'0');
end $$;

-- ===== 014_v4_checkout_payload_and_google_accounts.sql =====
-- V4: (1) paid online checkouts create their order on the server even if the browser never returns,
--     (2) Google accounts have no mobile number until the first delivery address.
alter table public.payment_sessions add column if not exists customer_id uuid references public.customers(id) on delete set null;
alter table public.payment_sessions add column if not exists checkout_payload jsonb;
alter table public.payment_sessions add column if not exists customer_phone varchar(10);
alter table public.payment_sessions add column if not exists checkout_fingerprint text;
alter table public.customers alter column phone drop not null;
create unique index if not exists customers_email_lower_uidx on public.customers (lower(email)) where email is not null;

-- ===== 015_far_delivery_call_confirmation.sql =====
-- V4.2: orders beyond the local delivery radius wait for a phone call before they are confirmed.
-- This function lets the admin CONFIRM or REJECT such an order atomically (rejecting returns the stock).
create or replace function public.resolve_dhenora_call_confirmation(
  p_order_id text,
  p_decision text,
  p_note text,
  p_actor text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order jsonb;
  v_products jsonb;
  v_item jsonb;
  v_idx bigint;
  v_status text;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_decision not in ('CONFIRM', 'REJECT') then raise exception 'invalid decision'; end if;
  select order_data into v_order from public.orders where order_id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if coalesce(v_order->'callConfirmation'->>'status', '') <> 'PENDING' then raise exception 'not pending'; end if;

  v_status := case when p_decision = 'CONFIRM' then 'Confirmed' else 'Cancelled' end;

  if p_decision = 'REJECT' then
    select value into v_products from public.store_state where key = 'products' for update;
    if v_products is not null and jsonb_typeof(v_products) = 'array' then
      for v_item in select value from jsonb_array_elements(v_order->'items') loop
        select ordinality into v_idx
          from jsonb_array_elements(v_products) with ordinality as p(value, ordinality)
          where value->>'id' = v_item->>'id' limit 1;
        if v_idx is not null then
          v_products := jsonb_set(v_products, array[(v_idx - 1)::text, 'stock'],
            to_jsonb(coalesce((v_products -> ((v_idx - 1)::int) ->> 'stock')::int, 0) + (v_item->>'qty')::int), false);
        end if;
        v_idx := null;
      end loop;
      update public.store_state set value = v_products, updated_at = now() where key = 'products';
    end if;
  end if;

  v_order := v_order || jsonb_build_object(
    'status', v_status,
    'callConfirmation', jsonb_build_object(
      'status', case when p_decision = 'CONFIRM' then 'CONFIRMED' else 'REJECTED' end,
      'at', v_now, 'by', left(coalesce(p_actor, ''), 120), 'note', left(coalesce(p_note, ''), 500)),
    'statusHistory', coalesce(v_order->'statusHistory', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status', v_status, 'date', v_now))
  );
  update public.orders set status = v_status, order_data = v_order, updated_at = now() where order_id = p_order_id;
  return v_order;
end;
$$;
revoke all on function public.resolve_dhenora_call_confirmation(text,text,text,text) from public, anon, authenticated;
grant execute on function public.resolve_dhenora_call_confirmation(text,text,text,text) to service_role;

-- ===== seed.sql =====
-- Initial product catalogue matching the uploaded storefront defaults.
-- Start empty: do not publish demo products, placeholder images, invented prices,
-- fabricated laboratory values/farm names, or unapproved promo codes.
insert into public.store_state(key, value) values
('products', '[]'::jsonb),
('coupons', '{}'::jsonb)
on conflict (key) do nothing;
-- ===== 016_lock_down_definer_functions.sql =====
-- 016: SECURITY DEFINER functions must not be callable with the public anon / authenticated keys.
-- Supabase exposes every public-schema function at /rest/v1/rpc/<name>. Functions are executable
-- by PUBLIC by default, so without this a holder of the (public) anon key could call
-- credit_dhenora_refund_wallet(...) with any customer id and amount to mint wallet balance.
-- Only the backend (service_role key, server side) calls these. Safe to re-run.
revoke all on function public.credit_dhenora_refund_wallet(uuid, numeric, uuid, varchar) from public, anon, authenticated;
revoke all on function public.expire_dhenora_wallet_credits() from public, anon, authenticated;
revoke all on function public.next_dhenora_invoice_number(text) from public, anon, authenticated;
grant execute on function public.credit_dhenora_refund_wallet(uuid, numeric, uuid, varchar) to service_role;
grant execute on function public.expire_dhenora_wallet_credits() to service_role;
grant execute on function public.next_dhenora_invoice_number(text) to service_role;

-- Verification (run after applying; every row must show can_anon = false):
--   select p.proname,
--          has_function_privilege('anon', p.oid, 'execute')          as can_anon,
--          has_function_privilege('authenticated', p.oid, 'execute') as can_authenticated
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and p.prosecdef and p.prokind = 'f'
--     and p.prorettype <> 'trigger'::regtype
--   order by 1;

-- ===== 017_export_bucket.sql =====
-- Private bucket for the weekly JSON export. Safe to re-run.
insert into storage.buckets (id, name, public)
values ('dhenora-exports', 'dhenora-exports', false)
on conflict (id) do update set public = excluded.public;


-- ============================================================================
-- PART 2: PERMISSIONS  (fixes "permission denied for table store_state")
-- Newer Supabase projects do not auto-grant new tables to the API roles, so the
-- Render API (which connects with the service_role key) gets 42501 errors.
-- ============================================================================
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tables/sequences/functions created by later migrations get the same grant.
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- The browser never talks to the database directly (only the Render API does),
-- so the public keys get no table access at all. RLS is also on for every table.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- ============================================================================
-- PART 3: STARTER CATALOGUE  (only if the products list is still empty)
-- Real names and prices. Photos, stock and MRP are placeholders: open
-- Admin -> Products and set the real photo and stock for each size.
-- ============================================================================
insert into public.store_state(key, value) values ('products', '[
 {"id":"ghee-500","category":"ghee","name":"Desi Cow Ghee","size":"500 ml","price":899,"mrp":899,"stock":50,"badge":"Bestseller","img":"/assets/logo.png","images":[],"desc":"Pure desi cow ghee, hand-churned the traditional way.","labTests":[]},
 {"id":"ghee-200","category":"ghee","name":"Desi Cow Ghee","size":"200 ml","price":399,"mrp":399,"stock":50,"badge":"","img":"/assets/logo.png","images":[],"desc":"Pure desi cow ghee, hand-churned the traditional way.","labTests":[]},
 {"id":"ghee-100","category":"ghee","name":"Desi Cow Ghee","size":"100 ml","price":249,"mrp":249,"stock":50,"badge":"","img":"/assets/logo.png","images":[],"desc":"Pure desi cow ghee, hand-churned the traditional way.","labTests":[]},
 {"id":"ghee-75","category":"ghee","name":"Desi Cow Ghee","size":"75 ml","price":199,"mrp":199,"stock":50,"badge":"Try Me","img":"/assets/logo.png","images":[],"desc":"Pure desi cow ghee, hand-churned the traditional way.","labTests":[]}
]'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now()
where public.store_state.value = '[]'::jsonb;

insert into public.store_state(key, value) values
 ('coupons', '{}'::jsonb), ('preferences', '{}'::jsonb)
on conflict (key) do nothing;

-- ============================================================================
-- PART 3b: NOTIFICATIONS (migration 018)
-- ============================================================================
-- 018: Notifications (in-app + browser push), campaigns/offers, and automatic event triggers.
-- Safe to re-run. Everything is written by the backend (service_role) or by the triggers below.

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'campaign' check (kind in ('campaign','offer','announcement')),
  title text not null,
  body text not null,
  link text,
  audience text not null default 'all' check (audience in ('all','members','buyers','new')),
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('admin','customer')),
  customer_id uuid references public.customers(id) on delete cascade,   -- null + audience 'customer' = broadcast to everyone
  campaign_id uuid references public.campaigns(id) on delete set null,
  type text not null,
  title text not null,
  body text not null default '',
  link text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_admin_idx on public.notifications (audience, created_at desc);
create index if not exists notifications_customer_idx on public.notifications (customer_id, created_at desc);
create index if not exists notifications_broadcast_idx on public.notifications (created_at desc) where audience = 'customer' and customer_id is null;
create index if not exists notifications_unpushed_idx on public.notifications (created_at) where pushed_at is null;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  audience text not null check (audience in ('admin','customer')),
  customer_id uuid references public.customers(id) on delete cascade,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_customer_idx on public.push_subscriptions (customer_id);
create index if not exists push_subscriptions_audience_idx on public.push_subscriptions (audience);

alter table public.campaigns enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all on public.campaigns, public.notifications, public.push_subscriptions from anon, authenticated;
grant all on public.campaigns, public.notifications, public.push_subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- Helper + triggers: every important event creates a notification automatically,
-- no matter which code path caused it (checkout, admin panel, webhooks, RPCs).
-- ---------------------------------------------------------------------------
create or replace function public.dh_notify(p_audience text, p_customer uuid, p_type text, p_title text, p_body text, p_link text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications(audience, customer_id, type, title, body, link, data)
  values (p_audience, p_customer, p_type, left(p_title, 140), left(coalesce(p_body, ''), 400), p_link, coalesce(p_data, '{}'::jsonb));
exception when others then
  null; -- a notification problem must never block an order, payment or withdrawal
end $$;

-- Orders: new order, status changes, payment received
create or replace function public.dh_trg_orders() returns trigger language plpgsql security definer set search_path = public as $$
declare
  msg text;
  ttl text;
begin
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'order_new', 'New order #' || new.order_id,
      'Rs ' || to_char(new.total, 'FM9,99,99,999') || ' - ' || coalesce(new.payment_method, 'COD') || case when new.paid then ' (paid)' else '' end,
      '/admin#orders', jsonb_build_object('orderId', new.order_id));
    if new.customer_id is not null then
      perform public.dh_notify('customer', new.customer_id, 'order_placed', 'Order placed', 'Thank you! Your order #' || new.order_id || ' has been received.', '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
    return new;
  end if;

  if new.paid and not coalesce(old.paid, false) then
    perform public.dh_notify('admin', null, 'payment_received', 'Payment received #' || new.order_id, 'Rs ' || to_char(new.total, 'FM9,99,99,999') || ' paid online', '/admin#orders', jsonb_build_object('orderId', new.order_id));
    if new.customer_id is not null then
      perform public.dh_notify('customer', new.customer_id, 'payment_received', 'Payment received', 'We received your payment for order #' || new.order_id || '.', '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.customer_id is not null then
      ttl := 'Order #' || new.order_id || ' - ' || new.status;
      msg := case lower(new.status)
        when 'confirmed' then 'Your order is confirmed and being prepared.'
        when 'packed' then 'Your order has been packed.'
        when 'shipped' then 'Your order is on its way. Track it from My Orders.'
        when 'out for delivery' then 'Your order is out for delivery today.'
        when 'delivered' then 'Delivered. We hope you love it! Please rate your experience.'
        when 'cancelled' then 'Your order was cancelled. Any payment will be refunded.'
        when 'awaiting confirmation' then 'We will call you shortly to confirm your delivery details.'
        else 'Status updated to ' || new.status || '.' end;
      perform public.dh_notify('customer', new.customer_id, 'order_status', ttl, msg, '/#orders', jsonb_build_object('orderId', new.order_id, 'status', new.status));
    end if;
    if lower(new.status) in ('cancelled','delivered','awaiting confirmation') then
      perform public.dh_notify('admin', null, 'order_status', 'Order #' || new.order_id || ' - ' || new.status, 'Status changed from ' || coalesce(old.status, '-') || ' to ' || new.status, '/admin#orders', jsonb_build_object('orderId', new.order_id, 'status', new.status));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dh_orders_notify on public.orders;
create trigger dh_orders_notify after insert or update on public.orders for each row execute function public.dh_trg_orders();

-- Withdrawals (referral/wallet payouts)
create or replace function public.dh_trg_withdrawals() returns trigger language plpgsql security definer set search_path = public as $$
declare cname text;
begin
  select name into cname from public.customers where id = new.customer_id;
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'withdrawal_request', 'Withdrawal request Rs ' || to_char(new.amount, 'FM9,99,99,999'),
      coalesce(cname, 'Customer') || ' requested a ' || new.method || ' payout', '/admin#customers', jsonb_build_object('withdrawalId', new.id));
    perform public.dh_notify('customer', new.customer_id, 'withdrawal_requested', 'Withdrawal requested',
      'Your request for Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' is received. We will process it soon.', '/#account', jsonb_build_object('withdrawalId', new.id));
  elsif new.status is distinct from old.status then
    perform public.dh_notify('customer', new.customer_id, 'withdrawal_' || lower(new.status),
      case new.status when 'Transferred' then 'Withdrawal sent' when 'Rejected' then 'Withdrawal rejected' else 'Withdrawal ' || lower(new.status) end,
      case new.status
        when 'Transferred' then 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' has been transferred to you.' || case when new.utr is not null and new.utr <> '' then ' Ref: ' || new.utr else '' end
        when 'Rejected' then 'Your withdrawal of Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' was rejected. The amount stays in your wallet.'
        else 'Your withdrawal of Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' is now ' || new.status || '.' end,
      '/#account', jsonb_build_object('withdrawalId', new.id, 'status', new.status));
  end if;
  return new;
end $$;
drop trigger if exists dh_withdrawals_notify on public.withdrawal_requests;
create trigger dh_withdrawals_notify after insert or update on public.withdrawal_requests for each row execute function public.dh_trg_withdrawals();

-- Support tokens (tickets)
create or replace function public.dh_trg_tickets() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'ticket_new', 'New support token', new.customer_name || ': ' || new.subject, '/admin#support', jsonb_build_object('ticketId', new.id));
  elsif new.status is distinct from old.status and new.customer_id is not null then
    perform public.dh_notify('customer', new.customer_id, 'ticket_status', 'Support ticket ' || lower(new.status), '"' || left(new.subject, 80) || '" is now ' || new.status || '.', '/#support', jsonb_build_object('ticketId', new.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_tickets_notify on public.support_tickets;
create trigger dh_tickets_notify after insert or update on public.support_tickets for each row execute function public.dh_trg_tickets();

create or replace function public.dh_trg_ticket_messages() returns trigger language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select id, customer_id, customer_name, subject into t from public.support_tickets where id = new.ticket_id;
  if t.id is null then return new; end if;
  if new.sender_role = 'customer' then
    perform public.dh_notify('admin', null, 'ticket_message', 'Customer reply: ' || left(t.subject, 60), t.customer_name || ': ' || left(new.message, 160), '/admin#support', jsonb_build_object('ticketId', t.id));
  elsif t.customer_id is not null then
    perform public.dh_notify('customer', t.customer_id, 'ticket_reply', 'Reply from Dhenora support', left(new.message, 200), '/#support', jsonb_build_object('ticketId', t.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_ticket_messages_notify on public.support_messages;
create trigger dh_ticket_messages_notify after insert on public.support_messages for each row execute function public.dh_trg_ticket_messages();

-- Wallet: rewards, refunds, adjustments (credits) and expiries
create or replace function public.dh_trg_wallet() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'credit' then
    perform public.dh_notify('customer', new.customer_id, 'wallet_credit', 'Wallet credited Rs ' || to_char(new.amount, 'FM9,99,99,999'), coalesce(new.reason, 'Added to your wallet'), '/#account', jsonb_build_object('transactionId', new.id));
  elsif lower(coalesce(new.reason, '')) like '%expired%' then
    perform public.dh_notify('customer', new.customer_id, 'wallet_expiry', 'Wallet credit expired', 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' of wallet credit has expired.', '/#account', jsonb_build_object('transactionId', new.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_wallet_notify on public.wallet_transactions;
create trigger dh_wallet_notify after insert on public.wallet_transactions for each row execute function public.dh_trg_wallet();

-- New customers
create or replace function public.dh_trg_customers() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.dh_notify('admin', null, 'customer_new', 'New customer', new.name || ' (' || new.phone || ') signed up', '/admin#customers', jsonb_build_object('customerId', new.id));
  return new;
end $$;
drop trigger if exists dh_customers_notify on public.customers;
create trigger dh_customers_notify after insert on public.customers for each row execute function public.dh_trg_customers();

-- Refunds
create or replace function public.dh_trg_refunds() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select customer_id into cid from public.orders where order_id = new.order_id;
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'refund_new', 'Refund started #' || new.order_id, 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' - ' || coalesce(new.reason, 'refund'), '/admin#orders', jsonb_build_object('orderId', new.order_id));
  elsif new.status is distinct from old.status then
    if cid is not null and new.status in ('SUCCESS','FAILED') then
      perform public.dh_notify('customer', cid, 'refund_status',
        case new.status when 'SUCCESS' then 'Refund processed' else 'Refund issue' end,
        case new.status when 'SUCCESS' then 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' refunded for order #' || new.order_id || '.' else 'Your refund for order #' || new.order_id || ' needs attention. Our team will contact you.' end,
        '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
    if new.status = 'FAILED' then
      perform public.dh_notify('admin', null, 'refund_failed', 'Refund FAILED #' || new.order_id, 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' refund failed. Check the payment gateway.', '/admin#orders', jsonb_build_object('orderId', new.order_id));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dh_refunds_notify on public.refunds;
create trigger dh_refunds_notify after insert or update on public.refunds for each row execute function public.dh_trg_refunds();

-- Only the backend/service role may call these helpers directly.
revoke all on function public.dh_notify(text, uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.dh_notify(text, uuid, text, text, text, text, jsonb) to service_role;


-- ============================================================================
-- PART 4: CHECKS  (read-only). Every row should show ok = true.
-- ============================================================================
select 'all 23 tables exist' as check_name,
       (select count(*) from information_schema.tables where table_schema='public' and table_name = any(array[
         'admin_security','audit_logs','campaigns','customers','inventory_movements','invoice_sequences','invoices',
         'notification_events','notifications','orders','password_reset_tokens','payment_sessions','product_batches','push_subscriptions','refunds',
         'shadowfax_webhook_events','store_state','support_messages','support_tickets','user_sessions',
         'wallet_credit_lots','wallet_transactions','withdrawal_requests'])) = 23 as ok
union all
select 'service_role can read+write store_state',
       has_table_privilege('service_role','public.store_state','select')
   and has_table_privilege('service_role','public.store_state','insert')
union all
select 'service_role can use every table',
       not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relkind = 'r'
                     and not (has_table_privilege('service_role', c.oid, 'select')
                          and has_table_privilege('service_role', c.oid, 'insert')
                          and has_table_privilege('service_role', c.oid, 'update')
                          and has_table_privilege('service_role', c.oid, 'delete')))
union all
select 'anon key has no table access',
       not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relkind = 'r'
                     and has_table_privilege('anon', c.oid, 'select,insert,update,delete'))
union all
select 'row level security is on for every table',
       not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
                   where n.nspname='public' and c.relkind='r' and not c.relrowsecurity)
union all
select 'catalogue has products',
       coalesce(jsonb_array_length((select value from public.store_state where key='products')), 0) > 0;
