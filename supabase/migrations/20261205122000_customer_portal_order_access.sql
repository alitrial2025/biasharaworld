create function public.customer_portal_order_access(target_business uuid, buyer uuid, legacy_orders integer[])
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'owned', coalesce(jsonb_agg(order_id) filter (where user_id = buyer), '[]'::jsonb),
    'assigned_elsewhere', coalesce(jsonb_agg(order_id) filter (where user_id <> buyer), '[]'::jsonb),
    'pending_payments', coalesce((
      select jsonb_agg(payment.order_id) from public.customer_order_payments payment
      where payment.business_id = target_business and payment.user_id = buyer and payment.paid_at is null
    ), '[]'::jsonb),
    'direct_methods', coalesce((
      select methods from public.merchant_direct_payments where business_id = target_business
    ), '[]'::jsonb)
  )
  from public.customer_order_access
  where business_id = target_business and (user_id = buyer or order_id = any(legacy_orders));
$$;

revoke all on function public.customer_portal_order_access(uuid, uuid, integer[]) from public, anon, authenticated;
grant execute on function public.customer_portal_order_access(uuid, uuid, integer[]) to service_role;
