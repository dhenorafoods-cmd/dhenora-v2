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
