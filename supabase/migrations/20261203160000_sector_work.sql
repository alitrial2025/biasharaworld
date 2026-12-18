create table public.sector_work_items (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id uuid not null,
  sector text not null check (sector in ('transport', 'construction', 'agriculture', 'education', 'healthcare', 'nonprofit')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_date date,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed')),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (business_id, id)
);

create index sector_work_items_recent on public.sector_work_items (business_id, created_at desc, id desc);
create index sector_work_items_by_sector on public.sector_work_items (business_id, sector, created_at desc, id desc);

alter table public.sector_work_items enable row level security;
revoke all on public.sector_work_items from public, anon, authenticated, service_role;
grant select on public.sector_work_items to service_role;

create function public.save_sector_work_item(
  target_business uuid, actor uuid, item_id uuid, item_sector text,
  item_title text, item_due_date date, item_status text
) returns public.sector_work_items language plpgsql security definer set search_path = '' as $$
declare saved public.sector_work_items;
begin
  perform 1 from public.business_members
  where business_id = target_business and user_id = actor and role in ('Owner', 'Manager')
  for share;
  if not found then
    raise exception 'Work item access denied' using errcode = '42501';
  end if;

  if item_status is null then
    insert into public.sector_work_items (business_id, id, sector, title, due_date, created_by, updated_by)
    values (target_business, item_id, item_sector, item_title, item_due_date, actor, actor)
    on conflict (business_id, id) do nothing
    returning * into saved;

    if not found then
      select * into saved from public.sector_work_items where business_id = target_business and id = item_id;
      if saved.sector is distinct from item_sector or saved.title is distinct from item_title
        or saved.due_date is distinct from item_due_date or saved.created_by is distinct from actor then
        raise exception 'Work item ID already in use' using errcode = '23505';
      end if;
    end if;
  else
    select * into saved from public.sector_work_items where business_id = target_business and id = item_id for update;
    if not found then
      return null;
    end if;
    if saved.status is distinct from item_status then
      update public.sector_work_items set status = item_status, updated_by = actor, updated_at = clock_timestamp()
      where business_id = target_business and id = item_id returning * into saved;
    end if;
  end if;

  return saved;
end;
$$;

revoke all on function public.save_sector_work_item(uuid, uuid, uuid, text, text, date, text)
  from public, anon, authenticated;
grant execute on function public.save_sector_work_item(uuid, uuid, uuid, text, text, date, text)
  to service_role;
