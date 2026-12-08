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
