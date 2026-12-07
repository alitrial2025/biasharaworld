create table public.business_subscriptions (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  requested_plan text check (requested_plan in ('starter', 'growth', 'business')),
  active_plan text check (active_plan in ('starter', 'growth', 'business')),
  period_ends_at timestamptz,
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint business_subscriptions_period_check check (
    case when active_plan in ('growth', 'business') then period_ends_at is not null
      else period_ends_at is null
    end
  )
);

alter table public.business_subscriptions enable row level security;
revoke all on public.business_subscriptions from public, anon, authenticated, service_role;
grant select on public.business_subscriptions to service_role;

create function public.request_business_plan(
  target_business uuid, actor uuid, plan text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.business_members
    where business_id = target_business and user_id = actor and role = 'Owner'
  ) then
    raise exception 'Only the owner can choose a subscription plan.' using errcode = '42501';
  end if;
  if plan is null or plan not in ('starter', 'growth', 'business') then
    raise exception 'Choose a valid subscription plan.' using errcode = '22023';
  end if;
  insert into public.business_subscriptions as subscription
    (business_id, requested_plan, requested_by, requested_at)
  values (target_business, plan, actor, clock_timestamp())
  on conflict (business_id) do update set
    requested_plan = excluded.requested_plan,
    requested_by = excluded.requested_by,
    requested_at = excluded.requested_at,
    updated_at = excluded.requested_at
  where subscription.requested_plan is distinct from excluded.requested_plan;
end;
$$;

-- Called only by the service after a subscription has actually been confirmed.
-- An owner plan request never becomes an activation or changes the paid-through date.
create function public.set_confirmed_business_plan(
  target_business uuid, plan text, paid_through timestamptz default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if plan is null or plan not in ('starter', 'growth', 'business')
    or (plan in ('growth', 'business') and (paid_through is null or paid_through <= clock_timestamp()))
    or (plan = 'starter' and paid_through is not null)
  then
    raise exception 'Invalid confirmed plan or subscription period.' using errcode = '22023';
  end if;
  insert into public.business_subscriptions (business_id, active_plan, period_ends_at)
  values (target_business, plan, paid_through)
  on conflict (business_id) do update set
    active_plan = excluded.active_plan, period_ends_at = excluded.period_ends_at, updated_at = clock_timestamp();
end;
$$;

revoke all on function public.request_business_plan(uuid, uuid, text),
  public.set_confirmed_business_plan(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.request_business_plan(uuid, uuid, text),
  public.set_confirmed_business_plan(uuid, text, timestamptz) to service_role;
