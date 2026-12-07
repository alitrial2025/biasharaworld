create table public.merchant_direct_payments (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  methods jsonb not null check (jsonb_typeof(methods) = 'array' and jsonb_array_length(methods) between 1 and 3),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

alter table public.merchant_direct_payments enable row level security;
revoke all on public.merchant_direct_payments from public, anon, authenticated, service_role;
grant select on public.merchant_direct_payments to service_role;

create function public.save_merchant_direct_payments(target_business uuid, actor uuid, payment_methods jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Share the same first lock as order checkout and payment confirmation.
  perform 1 from public.business_records where business_id = target_business for update;
  perform 1 from public.businesses where id = target_business and owner_id = actor for share;
  if not found then raise exception 'Direct payment settings are owner-only' using errcode = '42501'; end if;

  if jsonb_array_length(payment_methods) = 0 then
    delete from public.merchant_direct_payments where business_id = target_business;
  else
    insert into public.merchant_direct_payments(business_id, methods, updated_by)
    values (target_business, payment_methods, actor)
    on conflict (business_id) do update set
      methods = excluded.methods, updated_by = excluded.updated_by, updated_at = clock_timestamp();
  end if;
end;
$$;

create function public.require_provider_checkout_mode() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.merchant_direct_payments where business_id = new.business_id) then
    raise exception 'This merchant accepts direct payments for this order' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger require_provider_checkout_mode before insert on public.customer_order_payments
for each row execute function public.require_provider_checkout_mode();

revoke all on function public.save_merchant_direct_payments(uuid, uuid, jsonb),
  public.require_provider_checkout_mode() from public, anon, authenticated;
grant execute on function public.save_merchant_direct_payments(uuid, uuid, jsonb) to service_role;
