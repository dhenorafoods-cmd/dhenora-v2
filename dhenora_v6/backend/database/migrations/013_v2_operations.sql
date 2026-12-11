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
