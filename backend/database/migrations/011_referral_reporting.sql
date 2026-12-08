-- Referral reporting index. Referral dashboards query orders by the referrer's code.
create index if not exists orders_referred_by_created_at_idx
  on public.orders (referred_by, created_at desc)
  where referred_by is not null;
