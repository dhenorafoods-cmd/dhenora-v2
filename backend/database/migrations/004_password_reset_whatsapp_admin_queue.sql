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
