-- V4: (1) paid online checkouts create their order on the server even if the browser never returns,
--     (2) Google accounts have no mobile number until the first delivery address.
alter table public.payment_sessions add column if not exists customer_id uuid references public.customers(id) on delete set null;
alter table public.payment_sessions add column if not exists checkout_payload jsonb;
alter table public.payment_sessions add column if not exists customer_phone varchar(10);
alter table public.payment_sessions add column if not exists checkout_fingerprint text;
alter table public.customers alter column phone drop not null;
create unique index if not exists customers_email_lower_uidx on public.customers (lower(email)) where email is not null;
