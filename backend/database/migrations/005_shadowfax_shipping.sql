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
