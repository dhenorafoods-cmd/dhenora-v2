-- Initial product catalogue matching the uploaded storefront defaults.
-- Start empty: do not publish demo products, placeholder images, invented prices,
-- fabricated laboratory values/farm names, or unapproved promo codes.
insert into public.store_state(key, value) values
('products', '[]'::jsonb),
('coupons', '{}'::jsonb)
on conflict (key) do nothing;