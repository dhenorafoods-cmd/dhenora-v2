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
