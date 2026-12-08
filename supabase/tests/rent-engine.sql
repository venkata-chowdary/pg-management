-- Phase 9 rent engine test. Everything is rolled back at the end, so no data is left behind.
-- A failed check stops with an error that names the check.
-- generate_rent_dues also runs for other workspaces inside this transaction; those rows are rolled back too.

begin;

do $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  test_workspace_id uuid;
  tenant_today_id uuid;
  tenant_raise_now_id uuid;
  tenant_raise_later_id uuid;
  tenant_out_today_id uuid;
  tenant_out_tomorrow_id uuid;
  tenant_month_end_id uuid;
  last_day_previous_month date := (date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date - 1);
  month_end_due_day integer;
  expected_period_end date;
  generated jsonb;
  counted bigint;
  found_amount bigint;
  found_period_end date;
  found_period_start date;
  case_day integer;
  case_month date;
  expected_due date;
  previous_period_end date;
begin
  -- 1. Due dates on short months. Day 29, 30 and 31 in a leap February, a normal February, April and January.
  for case_day, case_month, expected_due in
    select * from (values
      (29, date '2028-02-01', date '2028-02-29'),
      (30, date '2028-02-01', date '2028-02-29'),
      (31, date '2028-02-01', date '2028-02-29'),
      (29, date '2027-02-01', date '2027-02-28'),
      (30, date '2027-02-01', date '2027-02-28'),
      (31, date '2027-02-01', date '2027-02-28'),
      (30, date '2027-04-01', date '2027-04-30'),
      (31, date '2027-04-01', date '2027-04-30'),
      (31, date '2027-01-01', date '2027-01-31'),
      (1, date '2027-01-01', date '2027-01-01')
    ) as cases (day_of_month, month_start, due)
  loop
    if private.due_date_in_month(case_month, case_day) <> expected_due then
      raise exception 'check 1 failed: day % in % gave %, expected %', case_day, case_month, private.due_date_in_month(case_month, case_day), expected_due;
    end if;
  end loop;

  -- 2. The period end is the next due date and is exclusive: each period ends where the next one starts.
  for case_day in select unnest(array[29, 30, 31]) loop
    previous_period_end := null;
    for case_month in select generate_series(date '2027-01-01', date '2028-04-01', interval '1 month')::date loop
      expected_due := private.due_date_in_month(case_month, case_day);
      if previous_period_end is not null and previous_period_end <> expected_due then
        raise exception 'check 2 failed: due day %, period ending % does not meet the next due date % in %', case_day, previous_period_end, expected_due, case_month;
      end if;
      previous_period_end := private.due_date_in_month((case_month + interval '1 month')::date, case_day);
    end loop;
  end loop;

  insert into public.workspaces (name, slug) values ('Rent Engine Test PG', 'rent-engine-test') returning id into test_workspace_id;

  -- 3. A tenant whose due day is today gets exactly one rent due with the right amount and period.
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (test_workspace_id, 'Engine Today', '919400000001', today - 100) returning id into tenant_today_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values (test_workspace_id, tenant_today_id, 800000, extract(day from today)::smallint, today - 100);

  -- 4. Rent change mid-stay: a change that starts today applies to today's due; one that starts tomorrow does not.
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (test_workspace_id, 'Engine Raise Now', '919400000002', today - 100) returning id into tenant_raise_now_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values
    (test_workspace_id, tenant_raise_now_id, 800000, extract(day from today)::smallint, today - 100),
    (test_workspace_id, tenant_raise_now_id, 900000, extract(day from today)::smallint, today);
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (test_workspace_id, 'Engine Raise Later', '919400000003', today - 100) returning id into tenant_raise_later_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values
    (test_workspace_id, tenant_raise_later_id, 800000, extract(day from today)::smallint, today - 100),
    (test_workspace_id, tenant_raise_later_id, 950000, extract(day from today)::smallint, today + 1);

  -- 5. Move-out: moving out today means no rent due today; moving out tomorrow still gets today's.
  insert into public.tenants (workspace_id, full_name, phone, move_in_date, move_out_date) values (test_workspace_id, 'Engine Out Today', '919400000004', today - 100, today) returning id into tenant_out_today_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values (test_workspace_id, tenant_out_today_id, 800000, extract(day from today)::smallint, today - 100);
  insert into public.tenants (workspace_id, full_name, phone, move_in_date, move_out_date) values (test_workspace_id, 'Engine Out Tomorrow', '919400000005', today - 100, today + 1) returning id into tenant_out_tomorrow_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values (test_workspace_id, tenant_out_tomorrow_id, 800000, extract(day from today)::smallint, today - 100);

  generated := private.generate_rent_dues(0, 0);

  select count(*) into counted from public.rent_dues where tenant_id = tenant_today_id;
  if counted <> 1 then raise exception 'check 3 failed: expected 1 rent due for a tenant due today, got %', counted; end if;
  select amount_minor, period_start, period_end into found_amount, found_period_start, found_period_end from public.rent_dues where tenant_id = tenant_today_id;
  expected_period_end := private.due_date_in_month((date_trunc('month', today) + interval '1 month')::date, extract(day from today)::integer);
  if found_amount <> 800000 or found_period_start <> today or found_period_end <> expected_period_end then
    raise exception 'check 3 failed: amount %, period % to %, expected the period to end %', found_amount, found_period_start, found_period_end, expected_period_end;
  end if;

  select amount_minor into found_amount from public.rent_dues where tenant_id = tenant_raise_now_id;
  if found_amount is distinct from 900000 then raise exception 'check 4 failed: a rent change starting today gave %', found_amount; end if;
  select amount_minor into found_amount from public.rent_dues where tenant_id = tenant_raise_later_id;
  if found_amount is distinct from 800000 then raise exception 'check 4 failed: a rent change starting tomorrow gave % for today', found_amount; end if;

  select count(*) into counted from public.rent_dues where tenant_id = tenant_out_today_id;
  if counted <> 0 then raise exception 'check 5 failed: a tenant moving out today got a rent due'; end if;
  select count(*) into counted from public.rent_dues where tenant_id = tenant_out_tomorrow_id;
  if counted <> 1 then raise exception 'check 5 failed: a tenant moving out tomorrow got % rent dues, expected 1', counted; end if;

  -- 6. Generating twice creates no duplicates.
  generated := private.generate_rent_dues(0, 0);
  if (generated ->> 'created')::bigint <> 0 then
    raise exception 'check 6 failed: the second run created % rent dues', generated ->> 'created';
  end if;
  select count(*) into counted from public.rent_dues where workspace_id = test_workspace_id;
  if counted <> 4 then raise exception 'check 6 failed: expected 4 rent dues in the test workspace, got %', counted; end if;

  -- 7. A tenant who joined on the last day of the previous month: the first rent is due that day and the period runs to the next due date.
  month_end_due_day := extract(day from last_day_previous_month)::integer;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (test_workspace_id, 'Engine Month End', '919400000006', last_day_previous_month) returning id into tenant_month_end_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values (test_workspace_id, tenant_month_end_id, 700000, month_end_due_day::smallint, last_day_previous_month);
  generated := private.generate_rent_dues((today - last_day_previous_month), 0);
  select period_start, period_end into found_period_start, found_period_end from public.rent_dues where tenant_id = tenant_month_end_id and due_date = last_day_previous_month;
  if found_period_start is null then raise exception 'check 7 failed: no rent due on the move-in day %', last_day_previous_month; end if;
  expected_period_end := private.due_date_in_month(date_trunc('month', today)::date, month_end_due_day);
  if found_period_end <> expected_period_end then
    raise exception 'check 7 failed: period end % but the next due date is %', found_period_end, expected_period_end;
  end if;
  generated := private.generate_rent_dues((today - last_day_previous_month), 0);
  select count(*) into counted from public.rent_dues where tenant_id = tenant_month_end_id and period_start = last_day_previous_month;
  if counted <> 1 then raise exception 'check 7 failed: running again left % rent dues for the first period', counted; end if;

  raise notice 'All rent engine checks passed.';
end;
$$;

rollback;
