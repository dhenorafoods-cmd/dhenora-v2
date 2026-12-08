-- DHENORA deploy check. Paste into Supabase -> SQL Editor -> Run. Read-only: changes nothing.
-- Every section should show ok = true / zero problem rows.

-- 1) All required tables exist (problem rows listed = missing tables)
select t as missing_table
from unnest(array['admin_security','audit_logs','customers','inventory_movements','invoice_sequences','invoices','notification_events','orders','password_reset_tokens','payment_sessions','product_batches','refunds','shadowfax_webhook_events','store_state','support_messages','support_tickets','user_sessions','wallet_credit_lots','wallet_transactions','withdrawal_requests']) t
where not exists (select 1 from information_schema.tables where table_schema='public' and table_name=t);

-- 2) Row level security is ON for every table (problem rows = RLS off)
select relname as table_without_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;

-- 3) All required functions exist (problem rows = missing functions)
select f as missing_function
from unnest(array['admin_adjust_customer_wallet','complete_dhenora_password_reset','complete_dhenora_withdrawal','create_dhenora_order','create_dhenora_withdrawal','credit_dhenora_refund_wallet','credit_referrer_on_delivery','dhenora_wallet_transaction_to_lot','expire_dhenora_wallet_credits','next_dhenora_invoice_number','resolve_dhenora_call_confirmation']) f
where not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=f);

-- 4) SECURITY: no custom function may be callable with the public anon key. Must return ZERO rows.
select p.proname as callable_by_anon
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f' and p.prorettype <> 'trigger'::regtype
  and p.proname = any(array['admin_adjust_customer_wallet','complete_dhenora_password_reset','complete_dhenora_withdrawal','create_dhenora_order','create_dhenora_withdrawal','credit_dhenora_refund_wallet','credit_referrer_on_delivery','dhenora_wallet_transaction_to_lot','expire_dhenora_wallet_credits','next_dhenora_invoice_number','resolve_dhenora_call_confirmation'])
  and has_function_privilege('anon', p.oid, 'execute');

-- 5) Seed rows present
select key, jsonb_typeof(value) as type, updated_at from public.store_state order by key;
