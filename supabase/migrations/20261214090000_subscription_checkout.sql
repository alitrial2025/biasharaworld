-- Platform fees never use a merchant's settlement destination or order ledger.
create table public.subscription_checkouts (
  reference text primary key check (reference ~ '^plan-[a-f0-9-]{36}$'),
  business_id uuid not null references public.businesses(id) on delete cascade,
  owner_id uuid not null references auth.users(id),
  plan text not null check (plan in ('growth','business')),
  amount_minor bigint not null check (amount_minor > 0),
  domain text not null check (domain in ('test','live')),
  checkout_url text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  transaction_id text unique,
  period_ends_at timestamptz,
  check ((paid_at is null and transaction_id is null and period_ends_at is null)
    or (paid_at is not null and transaction_id is not null and period_ends_at is not null))
);
create unique index subscription_one_pending on public.subscription_checkouts(business_id) where paid_at is null;
alter table public.subscription_checkouts enable row level security;
revoke all on public.subscription_checkouts from public, anon, authenticated, service_role;
grant select, delete, update(checkout_url) on public.subscription_checkouts to service_role;

create function public.begin_subscription_checkout(
  target uuid, actor uuid, chosen text, amount bigint, provider_mode text, ref text, expected_end timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare current_plan public.business_subscriptions;
begin
  perform 1 from public.businesses where id = target and owner_id = actor for update;
  if not found then raise exception 'Owner required' using errcode='42501'; end if;
  select * into current_plan from public.business_subscriptions where business_id = target for update;
  if current_plan.period_ends_at is distinct from expected_end or
    (current_plan.period_ends_at > now() and current_plan.active_plan <> chosen) then
    raise exception 'Check current plan' using errcode='22023';
  end if;
  insert into public.subscription_checkouts(reference,business_id,owner_id,plan,amount_minor,domain)
  values (ref,target,actor,chosen,amount,provider_mode);
end;
$$;

create function public.confirm_subscription_checkout(
  ref text, provider_id text, paid timestamptz, amount bigint, provider_mode text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  bill public.subscription_checkouts;
  current_plan public.business_subscriptions;
  next_end timestamptz;
begin
  select * into strict bill from public.subscription_checkouts where reference = ref for update;
  if bill.amount_minor is distinct from amount or bill.domain is distinct from provider_mode
      or paid is null or nullif(provider_id,'') is null then
    raise exception 'Unmatched payment' using errcode='22023';
  end if;
  if bill.paid_at is not null then
    if bill.transaction_id <> provider_id then raise exception 'Different payment' using errcode='22023'; end if;
    return;
  end if;
  perform 1 from public.businesses where id = bill.business_id and owner_id = bill.owner_id for update;
  if not found then raise exception 'Owner changed' using errcode='42501'; end if;
  select * into current_plan from public.business_subscriptions where business_id = bill.business_id for update;
  if current_plan.period_ends_at > now() and current_plan.active_plan <> bill.plan then
    raise exception 'Paid plan changed' using errcode='22023';
  end if;
  next_end := ((greatest(now(),current_plan.period_ends_at) at time zone 'Africa/Nairobi') + interval '1 month') at time zone 'Africa/Nairobi';
  perform public.set_confirmed_business_plan(bill.business_id, bill.plan, next_end);
  update public.business_subscriptions set requested_plan = null, requested_by = null, requested_at = null
    where business_id = bill.business_id and requested_plan = bill.plan;
  update public.subscription_checkouts set paid_at = paid, transaction_id = provider_id, period_ends_at = next_end
    where reference = ref;
end;
$$;

revoke all on function public.begin_subscription_checkout(uuid,uuid,text,bigint,text,text,timestamptz),
  public.confirm_subscription_checkout(text,text,timestamptz,bigint,text) from public,anon,authenticated;
grant execute on function public.begin_subscription_checkout(uuid,uuid,text,bigint,text,text,timestamptz),
  public.confirm_subscription_checkout(text,text,timestamptz,bigint,text) to service_role;
