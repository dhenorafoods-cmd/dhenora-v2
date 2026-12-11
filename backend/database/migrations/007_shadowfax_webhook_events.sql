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
