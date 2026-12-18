-- The save RPC locks the work item before changing its records. Validation,
-- status transitions and updates to a given work item's ledger serialize there.
create function public.check_sector_work_record_integrity()
returns trigger language plpgsql set search_path = '' as $$
declare
  values_json jsonb := new.record_values;
  active_status text;
  record_reference text := lower(values_json ->> 'reference');
  parent_type text;
  parent_key text := 'reference';
  child_key text;
  amount_key text;
  parent_amount_key text;
  reference_value text;
  parent_values jsonb;
  cumulative numeric;
  restricted_limit numeric;
begin
  if tg_op = 'UPDATE' and (old.voided_at is not null or new.voided_at is null) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if record_reference is not null and exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.work_id and r.id <> new.id
        and r.voided_at is null and r.record_type = new.record_type
        and lower(r.record_values ->> 'reference') = record_reference
    ) then
      raise exception 'An active record already uses this reference.';
    end if;

    if exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.work_id and r.id <> new.id
        and r.voided_at is null and (
          (new.record_type = 'run_plan' and r.record_type = 'run_plan')
          or (new.record_type = 'harvest_lot' and r.record_type = 'harvest_lot'
            and lower(r.record_values ->> 'lot') = lower(values_json ->> 'lot'))
          or (new.record_type = 'restricted_fund' and r.record_type = 'restricted_fund'
            and lower(r.record_values ->> 'fund') = lower(values_json ->> 'fund'))
          or (new.record_type = 'cohort_enrolment' and r.record_type = 'cohort_enrolment'
            and lower(r.record_values ->> 'cohort') = lower(values_json ->> 'cohort')
            and lower(r.record_values ->> 'learner') = lower(values_json ->> 'learner'))
          or (new.record_type in ('attendance_present', 'attendance_absent')
            and r.record_type in ('attendance_present', 'attendance_absent')
            and lower(r.record_values ->> 'cohort') = lower(values_json ->> 'cohort')
            and lower(r.record_values ->> 'learner') = lower(values_json ->> 'learner')
            and lower(r.record_values ->> 'session') = lower(values_json ->> 'session')
            and r.record_values ->> 'session_date' = values_json ->> 'session_date')
          or (new.record_type = 'volunteer_shift' and r.record_type = 'volunteer_shift'
            and lower(r.record_values ->> 'volunteer') = lower(values_json ->> 'volunteer')
            and lower(r.record_values ->> 'activity') = lower(values_json ->> 'activity')
            and r.record_values ->> 'shift' = values_json ->> 'shift')
          or (new.record_type = 'grant_report' and r.record_type = 'grant_report'
            and lower(r.record_values ->> 'fund') = lower(values_json ->> 'fund')
            and r.record_values ->> 'from' = values_json ->> 'from'
            and r.record_values ->> 'through' = values_json ->> 'through')
        )
    ) then
      raise exception 'An active record already covers these details.';
    end if;

    if new.record_type in ('attendance_present', 'attendance_absent', 'fee_installment') and not exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.work_id and r.voided_at is null
        and r.record_type = 'cohort_enrolment'
        and lower(r.record_values ->> 'cohort') = lower(values_json ->> 'cohort')
        and lower(r.record_values ->> 'learner') = lower(values_json ->> 'learner')
    ) then
      raise exception 'Record this learner’s enrolment in the cohort first.';
    end if;

    case new.record_type
      when 'lot_sale' then
        parent_type := 'harvest_lot'; parent_key := 'lot'; child_key := 'lot';
        amount_key := 'kilograms'; parent_amount_key := 'kilograms';
      when 'buyer_payment' then
        parent_type := 'lot_sale'; child_key := 'sale';
        amount_key := 'amount'; parent_amount_key := 'amount';
      when 'milestone_payment' then
        parent_type := 'milestone_bill'; child_key := 'invoice';
        amount_key := 'amount'; parent_amount_key := 'amount';
      when 'fee_payment' then
        parent_type := 'fee_installment'; child_key := 'installment';
        amount_key := 'amount'; parent_amount_key := 'amount';
      when 'recall_disposition' then
        parent_type := 'lot_recall'; child_key := 'recall';
        amount_key := 'quantity'; parent_amount_key := 'affected';
      when 'donation', 'fund_expense', 'grant_report' then
        parent_type := 'restricted_fund'; parent_key := 'fund'; child_key := 'fund';
      else null;
    end case;

    if parent_type is not null then
      reference_value := lower(values_json ->> child_key);
      select r.record_values into parent_values
      from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.work_id and r.voided_at is null
        and r.record_type = parent_type and lower(r.record_values ->> parent_key) = reference_value;
      if not found then
        raise exception 'The linked reference was not found among active records for this work item.';
      end if;

      if amount_key is not null then
        select coalesce(sum((r.record_values ->> amount_key)::numeric), 0) into cumulative
        from public.sector_work_records r
        where r.business_id = new.business_id and r.work_id = new.work_id and r.voided_at is null
          and r.record_type = new.record_type and lower(r.record_values ->> child_key) = reference_value;
        if cumulative > (parent_values ->> parent_amount_key)::numeric then
          raise exception 'The total exceeds the remaining balance or quantity of the linked record.';
        end if;
      end if;
    end if;
  else
    if exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.work_id
        and r.id <> new.id and r.voided_at is null and (
          (new.record_type = 'harvest_lot' and r.record_type = 'lot_sale'
            and lower(r.record_values ->> 'lot') = lower(values_json ->> 'lot'))
          or (new.record_type = 'lot_sale' and r.record_type = 'buyer_payment'
            and lower(r.record_values ->> 'sale') = record_reference)
          or (new.record_type = 'milestone_bill' and r.record_type = 'milestone_payment'
            and lower(r.record_values ->> 'invoice') = record_reference)
          or (new.record_type = 'fee_installment' and r.record_type = 'fee_payment'
            and lower(r.record_values ->> 'installment') = record_reference)
          or (new.record_type = 'lot_recall' and r.record_type = 'recall_disposition'
            and lower(r.record_values ->> 'recall') = record_reference)
          or (new.record_type = 'restricted_fund' and r.record_type in ('donation', 'fund_expense', 'grant_report')
            and lower(r.record_values ->> 'fund') = lower(values_json ->> 'fund'))
          or (new.record_type = 'cohort_enrolment' and r.record_type in ('attendance_present', 'attendance_absent', 'fee_installment')
            and lower(r.record_values ->> 'cohort') = lower(values_json ->> 'cohort')
            and lower(r.record_values ->> 'learner') = lower(values_json ->> 'learner'))
        )
    ) then
      raise exception 'Void the active records linked to this entry before voiding it.';
    end if;
  end if;

  if (tg_op = 'INSERT' and new.record_type = 'fund_expense')
    or (tg_op = 'UPDATE' and new.record_type = 'donation') then
    select coalesce(sum((r.record_values ->> 'amount')::numeric) filter (where r.record_type = 'fund_expense'), 0),
           coalesce(sum((r.record_values ->> 'amount')::numeric) filter (where r.record_type = 'donation'), 0)
    into cumulative, restricted_limit
    from public.sector_work_records r
    where r.business_id = new.business_id and r.work_id = new.work_id and r.voided_at is null
      and r.record_type in ('donation', 'fund_expense')
      and lower(r.record_values ->> 'fund') = lower(values_json ->> 'fund');
    if cumulative > restricted_limit then
      raise exception 'This change would overdraw the restricted fund.';
    end if;
  end if;

  if (tg_op = 'INSERT' and new.record_type = 'run_plan')
    or (tg_op = 'UPDATE' and new.record_type = 'delivery_proof') then
    select i.status into active_status from public.sector_work_items i
    where i.business_id = new.business_id and i.id = new.work_id;
    if active_status = 'completed'
      and exists (
        select 1 from public.sector_work_records r
        where r.business_id = new.business_id and r.work_id = new.work_id
          and r.record_type = 'run_plan' and r.voided_at is null
      ) and not exists (
        select 1 from public.sector_work_records r
        where r.business_id = new.business_id and r.work_id = new.work_id
          and r.record_type = 'delivery_proof' and r.voided_at is null
      ) then
      raise exception 'A completed planned delivery run must retain delivery proof. Reopen the run before changing this record.';
    end if;
  end if;

  return new;
end;
$$;

create trigger sector_work_record_integrity
after insert or update of voided_at on public.sector_work_records
for each row execute function public.check_sector_work_record_integrity();

create function public.require_sector_delivery_proof()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.sector = 'transport' and new.status = 'completed' and old.status is distinct from new.status
    and exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.id
        and r.record_type = 'run_plan' and r.voided_at is null
    ) and not exists (
      select 1 from public.sector_work_records r
      where r.business_id = new.business_id and r.work_id = new.id
        and r.record_type = 'delivery_proof' and r.voided_at is null
    ) then
    raise exception 'Record delivery proof before completing this planned run.';
  end if;
  return new;
end;
$$;

create trigger sector_work_delivery_proof
before update of status on public.sector_work_items
for each row execute function public.require_sector_delivery_proof();

revoke all on function public.check_sector_work_record_integrity(),
  public.require_sector_delivery_proof() from public, anon, authenticated;
