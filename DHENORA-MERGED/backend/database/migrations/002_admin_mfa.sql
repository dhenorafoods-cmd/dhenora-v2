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
