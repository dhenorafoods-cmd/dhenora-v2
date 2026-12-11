-- 018: Notifications (in-app + browser push), campaigns/offers, and automatic event triggers.
-- Safe to re-run. Everything is written by the backend (service_role) or by the triggers below.

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'campaign' check (kind in ('campaign','offer','announcement')),
  title text not null,
  body text not null,
  link text,
  audience text not null default 'all' check (audience in ('all','members','buyers','new')),
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('admin','customer')),
  customer_id uuid references public.customers(id) on delete cascade,   -- null + audience 'customer' = broadcast to everyone
  campaign_id uuid references public.campaigns(id) on delete set null,
  type text not null,
  title text not null,
  body text not null default '',
  link text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_admin_idx on public.notifications (audience, created_at desc);
create index if not exists notifications_customer_idx on public.notifications (customer_id, created_at desc);
create index if not exists notifications_broadcast_idx on public.notifications (created_at desc) where audience = 'customer' and customer_id is null;
create index if not exists notifications_unpushed_idx on public.notifications (created_at) where pushed_at is null;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  audience text not null check (audience in ('admin','customer')),
  customer_id uuid references public.customers(id) on delete cascade,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_customer_idx on public.push_subscriptions (customer_id);
create index if not exists push_subscriptions_audience_idx on public.push_subscriptions (audience);

alter table public.campaigns enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all on public.campaigns, public.notifications, public.push_subscriptions from anon, authenticated;
grant all on public.campaigns, public.notifications, public.push_subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- Helper + triggers: every important event creates a notification automatically,
-- no matter which code path caused it (checkout, admin panel, webhooks, RPCs).
-- ---------------------------------------------------------------------------
create or replace function public.dh_notify(p_audience text, p_customer uuid, p_type text, p_title text, p_body text, p_link text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications(audience, customer_id, type, title, body, link, data)
  values (p_audience, p_customer, p_type, left(p_title, 140), left(coalesce(p_body, ''), 400), p_link, coalesce(p_data, '{}'::jsonb));
exception when others then
  null; -- a notification problem must never block an order, payment or withdrawal
end $$;

-- Orders: new order, status changes, payment received
create or replace function public.dh_trg_orders() returns trigger language plpgsql security definer set search_path = public as $$
declare
  msg text;
  ttl text;
begin
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'order_new', 'New order #' || new.order_id,
      'Rs ' || to_char(new.total, 'FM9,99,99,999') || ' - ' || coalesce(new.payment_method, 'COD') || case when new.paid then ' (paid)' else '' end,
      '/admin#orders', jsonb_build_object('orderId', new.order_id));
    if new.customer_id is not null then
      perform public.dh_notify('customer', new.customer_id, 'order_placed', 'Order placed', 'Thank you! Your order #' || new.order_id || ' has been received.', '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
    return new;
  end if;

  if new.paid and not coalesce(old.paid, false) then
    perform public.dh_notify('admin', null, 'payment_received', 'Payment received #' || new.order_id, 'Rs ' || to_char(new.total, 'FM9,99,99,999') || ' paid online', '/admin#orders', jsonb_build_object('orderId', new.order_id));
    if new.customer_id is not null then
      perform public.dh_notify('customer', new.customer_id, 'payment_received', 'Payment received', 'We received your payment for order #' || new.order_id || '.', '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.customer_id is not null then
      ttl := 'Order #' || new.order_id || ' - ' || new.status;
      msg := case lower(new.status)
        when 'confirmed' then 'Your order is confirmed and being prepared.'
        when 'packed' then 'Your order has been packed.'
        when 'shipped' then 'Your order is on its way. Track it from My Orders.'
        when 'out for delivery' then 'Your order is out for delivery today.'
        when 'delivered' then 'Delivered. We hope you love it! Please rate your experience.'
        when 'cancelled' then 'Your order was cancelled. Any payment will be refunded.'
        when 'awaiting confirmation' then 'We will call you shortly to confirm your delivery details.'
        else 'Status updated to ' || new.status || '.' end;
      perform public.dh_notify('customer', new.customer_id, 'order_status', ttl, msg, '/#orders', jsonb_build_object('orderId', new.order_id, 'status', new.status));
    end if;
    if lower(new.status) in ('cancelled','delivered','awaiting confirmation') then
      perform public.dh_notify('admin', null, 'order_status', 'Order #' || new.order_id || ' - ' || new.status, 'Status changed from ' || coalesce(old.status, '-') || ' to ' || new.status, '/admin#orders', jsonb_build_object('orderId', new.order_id, 'status', new.status));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dh_orders_notify on public.orders;
create trigger dh_orders_notify after insert or update on public.orders for each row execute function public.dh_trg_orders();

-- Withdrawals (referral/wallet payouts)
create or replace function public.dh_trg_withdrawals() returns trigger language plpgsql security definer set search_path = public as $$
declare cname text;
begin
  select name into cname from public.customers where id = new.customer_id;
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'withdrawal_request', 'Withdrawal request Rs ' || to_char(new.amount, 'FM9,99,99,999'),
      coalesce(cname, 'Customer') || ' requested a ' || new.method || ' payout', '/admin#customers', jsonb_build_object('withdrawalId', new.id));
    perform public.dh_notify('customer', new.customer_id, 'withdrawal_requested', 'Withdrawal requested',
      'Your request for Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' is received. We will process it soon.', '/#account', jsonb_build_object('withdrawalId', new.id));
  elsif new.status is distinct from old.status then
    perform public.dh_notify('customer', new.customer_id, 'withdrawal_' || lower(new.status),
      case new.status when 'Transferred' then 'Withdrawal sent' when 'Rejected' then 'Withdrawal rejected' else 'Withdrawal ' || lower(new.status) end,
      case new.status
        when 'Transferred' then 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' has been transferred to you.' || case when new.utr is not null and new.utr <> '' then ' Ref: ' || new.utr else '' end
        when 'Rejected' then 'Your withdrawal of Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' was rejected. The amount stays in your wallet.'
        else 'Your withdrawal of Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' is now ' || new.status || '.' end,
      '/#account', jsonb_build_object('withdrawalId', new.id, 'status', new.status));
  end if;
  return new;
end $$;
drop trigger if exists dh_withdrawals_notify on public.withdrawal_requests;
create trigger dh_withdrawals_notify after insert or update on public.withdrawal_requests for each row execute function public.dh_trg_withdrawals();

-- Support tokens (tickets)
create or replace function public.dh_trg_tickets() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'ticket_new', 'New support token', new.customer_name || ': ' || new.subject, '/admin#support', jsonb_build_object('ticketId', new.id));
  elsif new.status is distinct from old.status and new.customer_id is not null then
    perform public.dh_notify('customer', new.customer_id, 'ticket_status', 'Support ticket ' || lower(new.status), '"' || left(new.subject, 80) || '" is now ' || new.status || '.', '/#support', jsonb_build_object('ticketId', new.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_tickets_notify on public.support_tickets;
create trigger dh_tickets_notify after insert or update on public.support_tickets for each row execute function public.dh_trg_tickets();

create or replace function public.dh_trg_ticket_messages() returns trigger language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select id, customer_id, customer_name, subject into t from public.support_tickets where id = new.ticket_id;
  if t.id is null then return new; end if;
  if new.sender_role = 'customer' then
    perform public.dh_notify('admin', null, 'ticket_message', 'Customer reply: ' || left(t.subject, 60), t.customer_name || ': ' || left(new.message, 160), '/admin#support', jsonb_build_object('ticketId', t.id));
  elsif t.customer_id is not null then
    perform public.dh_notify('customer', t.customer_id, 'ticket_reply', 'Reply from Dhenora support', left(new.message, 200), '/#support', jsonb_build_object('ticketId', t.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_ticket_messages_notify on public.support_messages;
create trigger dh_ticket_messages_notify after insert on public.support_messages for each row execute function public.dh_trg_ticket_messages();

-- Wallet: rewards, refunds, adjustments (credits) and expiries
create or replace function public.dh_trg_wallet() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'credit' then
    perform public.dh_notify('customer', new.customer_id, 'wallet_credit', 'Wallet credited Rs ' || to_char(new.amount, 'FM9,99,99,999'), coalesce(new.reason, 'Added to your wallet'), '/#account', jsonb_build_object('transactionId', new.id));
  elsif lower(coalesce(new.reason, '')) like '%expired%' then
    perform public.dh_notify('customer', new.customer_id, 'wallet_expiry', 'Wallet credit expired', 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' of wallet credit has expired.', '/#account', jsonb_build_object('transactionId', new.id));
  end if;
  return new;
end $$;
drop trigger if exists dh_wallet_notify on public.wallet_transactions;
create trigger dh_wallet_notify after insert on public.wallet_transactions for each row execute function public.dh_trg_wallet();

-- New customers
create or replace function public.dh_trg_customers() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.dh_notify('admin', null, 'customer_new', 'New customer', new.name || ' (' || new.phone || ') signed up', '/admin#customers', jsonb_build_object('customerId', new.id));
  return new;
end $$;
drop trigger if exists dh_customers_notify on public.customers;
create trigger dh_customers_notify after insert on public.customers for each row execute function public.dh_trg_customers();

-- Refunds
create or replace function public.dh_trg_refunds() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select customer_id into cid from public.orders where order_id = new.order_id;
  if tg_op = 'INSERT' then
    perform public.dh_notify('admin', null, 'refund_new', 'Refund started #' || new.order_id, 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' - ' || coalesce(new.reason, 'refund'), '/admin#orders', jsonb_build_object('orderId', new.order_id));
  elsif new.status is distinct from old.status then
    if cid is not null and new.status in ('SUCCESS','FAILED') then
      perform public.dh_notify('customer', cid, 'refund_status',
        case new.status when 'SUCCESS' then 'Refund processed' else 'Refund issue' end,
        case new.status when 'SUCCESS' then 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' refunded for order #' || new.order_id || '.' else 'Your refund for order #' || new.order_id || ' needs attention. Our team will contact you.' end,
        '/#orders', jsonb_build_object('orderId', new.order_id));
    end if;
    if new.status = 'FAILED' then
      perform public.dh_notify('admin', null, 'refund_failed', 'Refund FAILED #' || new.order_id, 'Rs ' || to_char(new.amount, 'FM9,99,99,999') || ' refund failed. Check the payment gateway.', '/admin#orders', jsonb_build_object('orderId', new.order_id));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dh_refunds_notify on public.refunds;
create trigger dh_refunds_notify after insert or update on public.refunds for each row execute function public.dh_trg_refunds();

-- Only the backend/service role may call these helpers directly.
revoke all on function public.dh_notify(text, uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.dh_notify(text, uuid, text, text, text, text, jsonb) to service_role;
