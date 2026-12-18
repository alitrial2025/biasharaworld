create function public.read_industry_workspace(
  target_business uuid, acting_user uuid, expected_type text, expected_role text,
  target_sector text, target_queues jsonb, command_request_id uuid
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  member_role text;
  current_type text;
  current_revision integer;
  snapshot jsonb;
  previous public.industry_workspace_actions%rowtype;
  counts jsonb;
  now_at timestamptz := statement_timestamp();
  kenya_day date := (now_at at time zone 'Africa/Nairobi')::date;
begin
  select member.role, coalesce(workspace.state #>> '{profile,type}', '')
    into member_role, current_type
  from public.business_members as member
  join public.business_records as workspace using (business_id)
  where member.business_id = target_business and member.user_id = acting_user;

  if member_role is null or member_role is distinct from expected_role or not (
    member_role in ('Owner', 'Manager') or (
      member_role = 'Cashier' and target_sector = 'entertainment'
      and command_request_id is not null and target_queues is null
    )
  ) then
    raise exception 'Industry workspace access changed' using errcode = '42501';
  end if;
  if current_type is distinct from expected_type then
    raise sqlstate 'PT409' using message = 'Industry workspace type changed';
  end if;

  if command_request_id is not null then
    select * into previous from public.industry_workspace_actions
    where business_id = target_business and request_id = command_request_id;
    if found then
      return jsonb_build_object('previous', jsonb_build_object(
        'actor', previous.actor, 'command_hash', previous.command_hash
      ));
    end if;
  end if;

  select revision, records into current_revision, snapshot from public.industry_workspaces
  where business_id = target_business and sector = target_sector;
  snapshot := coalesce(snapshot, '[]'::jsonb);

  if target_queues is null then
    return jsonb_build_object('revision', coalesce(current_revision, 0), 'records', snapshot);
  end if;
  if (case when jsonb_typeof(target_queues) = 'array' then jsonb_array_length(target_queues) > 3 else true end) then
    raise exception 'Invalid industry summary queues' using errcode = '22023';
  end if;

  with queues as (
    select queue.ordinality, queue.spec->>'module' as module, queue.spec->'statuses' as statuses,
      queue.spec->>'field' as due_field, queue.spec->>'futureField' as future_field,
      to_char(kenya_day + coalesce((queue.spec->>'throughDays')::integer, 0), 'YYYY-MM-DD') as through_day
    from jsonb_array_elements(target_queues) with ordinality as queue(spec, ordinality)
  ), totals as (
    select queue.ordinality, count(*) as amount
    from jsonb_array_elements(snapshot) as entry(record)
    join queues as queue on entry.record->>'module' = queue.module
      and queue.statuses ? (entry.record->>'status')
    where (
      queue.due_field is null or (
        jsonb_typeof(entry.record->'values'->queue.due_field) = 'string'
        and nullif(entry.record->'values'->>queue.due_field, '') collate "C" <= queue.through_day
      )
    ) and (
      queue.future_field is null or case
        when jsonb_typeof(entry.record->'values'->queue.future_field) = 'string'
          and entry.record->'values'->>queue.future_field ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
          and pg_input_is_valid(entry.record->'values'->>queue.future_field, 'timestamp with time zone')
        then (entry.record->'values'->>queue.future_field)::timestamptz > now_at
        else false
      end
    )
    group by queue.ordinality
  )
  select jsonb_object_agg(queue.module, coalesce(totals.amount, 0) order by queue.ordinality)
    into counts from queues as queue left join totals using (ordinality);
  return jsonb_build_object('counts', coalesce(counts, '{}'::jsonb));
end;
$$;

revoke all on function public.read_industry_workspace(uuid, uuid, text, text, text, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.read_industry_workspace(uuid, uuid, text, text, text, jsonb, uuid)
  to service_role;
