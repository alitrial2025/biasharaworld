create or replace function public.save_industry_workspace(
  target_business uuid, acting_user uuid, expected_type text, target_sector text,
  expected_revision integer, command_id uuid, payload_hash text, target_record uuid,
  command_action text, next_records jsonb
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member_role text;
  current_type text;
  previous public.industry_workspace_actions%rowtype;
  current_revision integer;
  current_records jsonb;
  original_record jsonb;
  changed_record jsonb;
  record_module text;
  target_status text;
  current_owner uuid;
begin
  select state #>> '{profile,type}' into current_type from public.business_records
  where business_id = target_business for update;
  select role into member_role from public.business_members
  where business_id = target_business and user_id = acting_user;
  if member_role is null or not (
    member_role in ('Owner','Manager') or
    (member_role = 'Cashier' and target_sector = 'entertainment' and command_action = 'admit')
  ) then
    raise exception 'Industry workspace access denied' using errcode = '42501';
  end if;
  select * into previous from public.industry_workspace_actions
    where business_id = target_business and request_id = command_id;
  if found then
    if previous.actor is distinct from acting_user or previous.command_hash <> payload_hash then
      raise exception 'Request ID in use' using errcode = '23505';
    end if;
    return true;
  end if;
  if current_type is distinct from expected_type then return false; end if;

  insert into public.industry_workspaces (business_id, sector)
  values (target_business, target_sector) on conflict do nothing;
  select revision, records into current_revision, current_records from public.industry_workspaces
    where business_id = target_business and sector = target_sector;
  if current_revision <> expected_revision then return false; end if;

  if command_action = 'transition' then
    select entry.record into original_record
    from pg_catalog.jsonb_array_elements(current_records) as entry(record)
    where entry.record->>'id' = target_record::text;
    select entry.record into changed_record
    from pg_catalog.jsonb_array_elements(next_records) as entry(record)
    where entry.record->>'id' = target_record::text;
    record_module := original_record->>'module';
    target_status := changed_record->>'status';
    if record_module is null or record_module is distinct from changed_record->>'module' then
      raise exception 'Industry record unavailable' using errcode = '42501';
    end if;

    if target_sector = 'finance' and record_module in ('account-requests', 'deposit-requests', 'loan-reviews') then
      if target_status = 'In review' and changed_record ? 'reviewerId' then
        select b.owner_id into current_owner from public.businesses b
        join public.business_members m on m.business_id = b.id and m.user_id = b.owner_id and m.role = 'Owner'
        where b.id = target_business;
        if current_owner is null or changed_record->>'reviewerId' is distinct from current_owner::text
          or original_record->>'createdBy' is not distinct from current_owner::text then
          raise exception 'Bank reviews must be assigned to an independent active owner' using errcode = '42501';
        end if;
      elsif target_status in ('Approved', 'Declined') then
        if member_role <> 'Owner' or original_record->>'status' is distinct from 'In review'
          or original_record->>'createdBy' is null
          or original_record->>'createdBy' = acting_user::text
          or (original_record ? 'reviewerId' and original_record->>'reviewerId' is distinct from acting_user::text)
          or changed_record->>'reviewerId' is distinct from original_record->>'reviewerId' then
          raise exception 'Banking decisions require an independent owner reviewer' using errcode = '42501';
        end if;
      end if;
    end if;

    if member_role <> 'Owner' and (
      (target_sector = 'nonprofit' and record_module = 'fund-spend' and target_status in ('Recorded', 'Reversed'))
      or (target_sector = 'construction' and record_module = 'change-orders' and target_status = 'Approved')
      or (target_sector = 'construction' and record_module = 'progress-claims' and target_status = 'Certified')
      or (target_sector = 'entertainment' and record_module = 'tickets' and target_status = 'Refund recorded')
    ) then
      raise exception 'This transition requires the business owner' using errcode = '42501';
    end if;

    if target_sector = 'entertainment' and record_module = 'tickets' and target_status = 'Refund recorded'
      and (original_record->>'status' is distinct from 'Cancelled'
        or coalesce(trim(original_record #>> '{values,payment}'), '') = ''
        or coalesce(original_record #>> '{values,amount}', '') !~ '^[1-9][0-9]*$'
        or coalesce(trim(changed_record #>> '{values,refundReference}'), '') = '') then
      raise exception 'An external refund reference and a cancelled paid ticket are required' using errcode = '42501';
    end if;
  end if;

  update public.industry_workspaces set revision = revision + 1, records = next_records
    where business_id = target_business and sector = target_sector;
  insert into public.industry_workspace_actions(business_id, request_id, actor, command_hash, record_id, action)
    values (target_business, command_id, acting_user, payload_hash, target_record, command_action);
  return true;
end;
$$;
revoke all on function public.save_industry_workspace(uuid, uuid, text, text, integer, uuid, text, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_industry_workspace(uuid, uuid, text, text, integer, uuid, text, uuid, text, jsonb)
  to service_role;
