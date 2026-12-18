create table public.sector_work_records (
  business_id uuid not null,
  work_id uuid not null,
  id uuid not null,
  record_type text not null check (char_length(record_type) between 1 and 64),
  record_values jsonb not null check (jsonb_typeof(record_values) = 'object'),
  owner_only boolean not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  voided_by uuid references auth.users(id) on delete set null,
  voided_at timestamptz,
  primary key (business_id, work_id, id),
  foreign key (business_id, work_id) references public.sector_work_items(business_id, id) on delete cascade
);

create index sector_work_records_recent on public.sector_work_records (business_id, work_id, created_at desc, id desc);
create index sector_work_records_active on public.sector_work_records (business_id, work_id, record_type) where voided_at is null;

alter table public.sector_work_records enable row level security;
revoke all on public.sector_work_records from public, anon, authenticated, service_role;
grant select on public.sector_work_records to service_role;

create function public.save_sector_work_record(
  target_business uuid, target_work uuid, actor uuid, record_id uuid,
  entry_type text, entry_values jsonb, restricted_record boolean
) returns public.sector_work_records language plpgsql security definer set search_path = '' as $$
declare
  member_role text;
  saved public.sector_work_records;
begin
  select role into member_role from public.business_members
  where business_id = target_business and user_id = actor and role in ('Owner', 'Manager')
  for share;
  if not found then
    raise exception 'Sector record access denied' using errcode = '42501';
  end if;

  perform 1 from public.sector_work_items
  where business_id = target_business and id = target_work
  for update;
  if not found then
    return null;
  end if;

  if entry_type is not null then
    if restricted_record and member_role <> 'Owner' then
      raise exception 'Sector record access denied' using errcode = '42501';
    end if;
    select * into saved from public.sector_work_records
    where business_id = target_business and work_id = target_work and id = record_id;
    if found then
      if saved.owner_only and member_role <> 'Owner' then
        return null;
      end if;
      if saved.record_type is distinct from entry_type or saved.record_values is distinct from entry_values
        or saved.owner_only is distinct from restricted_record or saved.created_by is distinct from actor then
        raise exception 'Sector record ID already in use' using errcode = '23505';
      end if;
    else
      insert into public.sector_work_records (
        business_id, work_id, id, record_type, record_values, owner_only, created_by
      )
      values (target_business, target_work, record_id, entry_type, entry_values, restricted_record, actor)
      returning * into saved;
    end if;
  else
    select * into saved from public.sector_work_records
    where business_id = target_business and work_id = target_work and id = record_id
      and (member_role = 'Owner' or not owner_only)
    for update;
    if not found then
      return null;
    end if;
    if saved.voided_at is null then
      update public.sector_work_records set voided_at = clock_timestamp(), voided_by = actor
      where business_id = target_business and work_id = target_work and id = record_id
      returning * into saved;
    end if;
  end if;
  return saved;
end;
$$;

create function public.summarize_sector_work_records(
  target_business uuid, target_work uuid, actor uuid, numeric_fields jsonb
) returns table (type text, count bigint, totals jsonb)
language sql security definer set search_path = '' as $$
  with membership as (
    select role from public.business_members
    where business_id = target_business and user_id = actor and role in ('Owner', 'Manager')
  ),
  active as materialized (
    select record_type, record_values
    from public.sector_work_records cross join membership
    where business_id = target_business and work_id = target_work and voided_at is null
      and (membership.role = 'Owner' or not owner_only)
      and numeric_fields ? record_type
  ),
  counts as (
    select record_type, count(*) as record_count from active group by record_type
  ),
  sums as (
    select record_type, field.key, sum(
      case when (record_values ->> field.key) ~ '^[0-9]{1,24}(\.[0-9]{1,6})?$'
        then (record_values ->> field.key)::numeric end
    ) as total
    from active cross join lateral pg_catalog.jsonb_array_elements_text(numeric_fields -> record_type) as field(key)
    group by record_type, field.key
  )
  select counts.record_type, record_count, coalesce(
    jsonb_object_agg(sums.key, sums.total::text) filter (where sums.total is not null),
    '{}'::jsonb
  )
  from counts left join sums using (record_type)
  group by counts.record_type, record_count;
$$;

revoke all on function public.save_sector_work_record(uuid, uuid, uuid, uuid, text, jsonb, boolean),
  public.summarize_sector_work_records(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_sector_work_record(uuid, uuid, uuid, uuid, text, jsonb, boolean),
  public.summarize_sector_work_records(uuid, uuid, uuid, jsonb) to service_role;
