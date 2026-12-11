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
