-- V4.2: orders beyond the local delivery radius wait for a phone call before they are confirmed.
-- This function lets the admin CONFIRM or REJECT such an order atomically (rejecting returns the stock).
create or replace function public.resolve_dhenora_call_confirmation(
  p_order_id text,
  p_decision text,
  p_note text,
  p_actor text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order jsonb;
  v_products jsonb;
  v_item jsonb;
  v_idx bigint;
  v_status text;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_decision not in ('CONFIRM', 'REJECT') then raise exception 'invalid decision'; end if;
  select order_data into v_order from public.orders where order_id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if coalesce(v_order->'callConfirmation'->>'status', '') <> 'PENDING' then raise exception 'not pending'; end if;

  v_status := case when p_decision = 'CONFIRM' then 'Confirmed' else 'Cancelled' end;

  if p_decision = 'REJECT' then
    select value into v_products from public.store_state where key = 'products' for update;
    if v_products is not null and jsonb_typeof(v_products) = 'array' then
      for v_item in select value from jsonb_array_elements(v_order->'items') loop
        select ordinality into v_idx
          from jsonb_array_elements(v_products) with ordinality as p(value, ordinality)
          where value->>'id' = v_item->>'id' limit 1;
        if v_idx is not null then
          v_products := jsonb_set(v_products, array[(v_idx - 1)::text, 'stock'],
            to_jsonb(coalesce((v_products -> ((v_idx - 1)::int) ->> 'stock')::int, 0) + (v_item->>'qty')::int), false);
        end if;
        v_idx := null;
      end loop;
      update public.store_state set value = v_products, updated_at = now() where key = 'products';
    end if;
  end if;

  v_order := v_order || jsonb_build_object(
    'status', v_status,
    'callConfirmation', jsonb_build_object(
      'status', case when p_decision = 'CONFIRM' then 'CONFIRMED' else 'REJECTED' end,
      'at', v_now, 'by', left(coalesce(p_actor, ''), 120), 'note', left(coalesce(p_note, ''), 500)),
    'statusHistory', coalesce(v_order->'statusHistory', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status', v_status, 'date', v_now))
  );
  update public.orders set status = v_status, order_data = v_order, updated_at = now() where order_id = p_order_id;
  return v_order;
end;
$$;
revoke all on function public.resolve_dhenora_call_confirmation(text,text,text,text) from public, anon, authenticated;
grant execute on function public.resolve_dhenora_call_confirmation(text,text,text,text) to service_role;
