-- Test data only: 150 tenants (144 active, 6 inactive) in one test workspace, for checking the Tenants list at size.
-- Edit target_slug if needed, then run the whole file in the Supabase SQL Editor.
-- Safe to run again: it first deletes the tenants it added before (phone numbers starting 915) and nothing else.
-- It switches the workspace to a test plan with 200 active tenants and refuses to run on any workspace that is not on a test plan.
-- Seeded phone numbers start with 5, which no Indian mobile uses, so the reminders workflow can never message a real person.
-- Rent dues are made the way "Rent Dues - Create Upcoming" makes them. Statuses of the latest due are set directly, and no payment submissions or confirmations are created.

do $$
declare
  target_slug text := 'sunrise-boys-pg';   -- EDIT: slug of the test workspace

  today date := (now() at time zone 'Asia/Kolkata')::date;
  first_names text[] := array[
    'Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Rohan', 'Karthik', 'Siddharth', 'Rahul', 'Amit', 'Suresh',
    'Ramesh', 'Mahesh', 'Naveen', 'Praveen', 'Harish', 'Sandeep', 'Vikram', 'Manoj', 'Deepak', 'Nikhil',
    'Varun', 'Akash', 'Kiran', 'Pranav', 'Tejas', 'Ishaan', 'Yash', 'Harsh', 'Gaurav', 'Abhishek',
    'Sai', 'Venkat', 'Mohan', 'Rajesh', 'Anil', 'Sunil', 'Vijay', 'Ajay', 'Imran', 'Faisal',
    'Arun', 'Dinesh', 'Ganesh', 'Hemant', 'Jayesh', 'Kunal', 'Lokesh', 'Mayank', 'Neeraj', 'Omkar',
    'Prakash', 'Rakesh', 'Shashank', 'Tarun', 'Uday', 'Vishal', 'Wasim', 'Yogesh', 'Zaheer', 'Balaji'
  ];
  last_names text[] := array[
    'Sharma', 'Verma', 'Reddy', 'Nair', 'Iyer', 'Menon', 'Patel', 'Shah', 'Mehta', 'Joshi',
    'Kulkarni', 'Deshmukh', 'Patil', 'Singh', 'Kumar', 'Gupta', 'Agarwal', 'Bansal', 'Chowdary', 'Naidu',
    'Rao', 'Pillai', 'Das', 'Banerjee', 'Mukherjee', 'Chatterjee', 'Bose', 'Khan', 'Ansari', 'Shaikh',
    'Qureshi', 'Thakur', 'Yadav', 'Mishra', 'Pandey', 'Tiwari', 'Jain', 'Kapoor', 'Malhotra', 'Chauhan',
    'Bhatt', 'Hegde', 'Shetty'
  ];
  inactive_positions integer[] := array[20, 45, 70, 95, 120, 145];
  paused_positions integer[] := array[7, 61, 113];
  rent_change_position integer := 12;

  target_workspace_id uuid;
  current_plan_key text;
  seed_plan_id uuid;
  tenant_number integer;
  due_day integer;
  rent_minor bigint;
  move_in_month date;
  move_in date;
  move_out date;
  new_tenant_id uuid;
begin
  select id into target_workspace_id from public.workspaces where slug = target_slug;
  if target_workspace_id is null then
    raise exception 'No workspace with slug %. Check target_slug at the top of this file', target_slug;
  end if;

  select plan.key into current_plan_key
  from public.subscriptions subscription
  join public.subscription_plans plan on plan.id = subscription.plan_id
  where subscription.workspace_id = target_workspace_id;
  if current_plan_key is null or current_plan_key not in ('test', 'test-200') then
    raise exception 'Workspace % is not on a test plan (it is on %). The seed only runs on a test workspace', target_slug, current_plan_key;
  end if;

  insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor)
  values ('test-200', 'Test plan 200', 200, 0)
  on conflict (key) do update set active_tenant_limit = 200
  returning id into seed_plan_id;
  update public.subscriptions set plan_id = seed_plan_id where workspace_id = target_workspace_id;

  delete from public.tenants where workspace_id = target_workspace_id and phone like '915%';

  for tenant_number in 1..150 loop
    due_day := (tenant_number - 1) % 31 + 1;
    rent_minor := (6000 + 500 * ((tenant_number * 7) % 17)) * 100;

    move_in_month := (date_trunc('month', today::timestamp) - make_interval(months => 2 + tenant_number % 10))::date;
    while extract(day from (move_in_month + interval '1 month' - interval '1 day')) < due_day loop
      move_in_month := (move_in_month - interval '1 month')::date;
    end loop;
    move_in := move_in_month + (due_day - 1);

    move_out := null;
    if tenant_number = any (inactive_positions) then
      move_out := greatest(today - (10 + tenant_number % 40), move_in + 30);
    end if;

    insert into public.tenants (workspace_id, full_name, phone, status, move_in_date, move_out_date, reminders_paused)
    values (
      target_workspace_id,
      first_names[(tenant_number - 1) % 60 + 1] || ' ' || last_names[((tenant_number - 1) * 7 + (tenant_number - 1) / 60) % 43 + 1],
      '915' || lpad(((tenant_number * 7919 + 40200100) % 1000000000)::text, 9, '0'),
      case when tenant_number = any (inactive_positions) then 'inactive' else 'active' end,
      move_in,
      move_out,
      tenant_number = any (paused_positions)
    )
    returning id into new_tenant_id;

    insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
    values (target_workspace_id, new_tenant_id, rent_minor, due_day, move_in);

    insert into public.audit_events (workspace_id, actor_kind, action, entity_type, entity_id, details)
    values (target_workspace_id, 'system', 'tenant_created', 'tenant', new_tenant_id,
      jsonb_build_object('monthly_rent_minor', rent_minor, 'move_in_date', move_in));

    if tenant_number = rent_change_position then
      insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
      values (target_workspace_id, new_tenant_id, rent_minor + 100000, due_day,
        private.due_date_in_month((date_trunc('month', today::timestamp) - interval '2 months')::date, due_day));
      insert into public.audit_events (workspace_id, actor_kind, action, entity_type, entity_id, details)
      values (target_workspace_id, 'system', 'rent_changed', 'tenant', new_tenant_id,
        jsonb_build_object('amount_minor', rent_minor + 100000,
          'effective_from', private.due_date_in_month((date_trunc('month', today::timestamp) - interval '2 months')::date, due_day)));
    end if;

    if tenant_number = any (paused_positions) then
      insert into public.audit_events (workspace_id, actor_kind, action, entity_type, entity_id)
      values (target_workspace_id, 'system', 'reminders_paused', 'tenant', new_tenant_id);
    end if;

    if tenant_number = any (inactive_positions) then
      insert into public.audit_events (workspace_id, actor_kind, action, entity_type, entity_id, details)
      values (target_workspace_id, 'system', 'tenant_deactivated', 'tenant', new_tenant_id,
        jsonb_build_object('move_out_date', move_out));
    end if;
  end loop;

  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status)
  select
    tenant.workspace_id,
    tenant.id,
    term.due_date,
    term.due_date,
    private.due_date_in_month((month.month_start + interval '1 month')::date, term.due_day),
    term.amount_minor,
    'paid'
  from public.tenants tenant
  cross join lateral (
    select series.month_start::date as month_start
    from generate_series(
      date_trunc('month', tenant.move_in_date::timestamp),
      date_trunc('month', (today + 2)::timestamp),
      interval '1 month'
    ) as series (month_start)
  ) month
  cross join lateral (
    select
      rent_terms.amount_minor,
      rent_terms.due_day,
      private.due_date_in_month(month.month_start, rent_terms.due_day) as due_date
    from public.tenant_rent_terms rent_terms
    where rent_terms.tenant_id = tenant.id
      and rent_terms.effective_from <= private.due_date_in_month(month.month_start, rent_terms.due_day)
    order by rent_terms.effective_from desc
    limit 1
  ) term
  where tenant.workspace_id = target_workspace_id
    and tenant.phone like '915%'
    and term.due_date between tenant.move_in_date and today + 2
    and (tenant.move_out_date is null or term.due_date < tenant.move_out_date)
  on conflict (tenant_id, period_start) do nothing;

  with seeded as (
    select tenant.id, tenant.status, row_number() over (order by tenant.phone) as seed_position
    from public.tenants tenant
    where tenant.workspace_id = target_workspace_id and tenant.phone like '915%'
  ),
  ranked_dues as (
    select
      due.id,
      due.due_date,
      seeded.seed_position,
      row_number() over (partition by due.tenant_id order by due.due_date desc) as recency
    from public.rent_dues due
    join seeded on seeded.id = due.tenant_id
    where seeded.status = 'active'
  )
  update public.rent_dues due
  set status = case
    when ranked.recency = 1 and ranked.due_date > today then 'unpaid'
    when ranked.recency = 1 and today - ranked.due_date <= 15 and ranked.seed_position % 20 in (0, 1, 2) then 'not_verified'
    when ranked.recency = 1 and today - ranked.due_date <= 15 and ranked.seed_position % 20 in (3, 4, 5) then 'unpaid'
    when ranked.recency = 2 and ranked.seed_position % 37 = 5 then 'unpaid'
    else due.status
  end
  from ranked_dues ranked
  where ranked.id = due.id;

  raise notice 'Seeded 150 tenants in % (%)', target_slug, target_workspace_id;
end
$$;

select display_label, count(*) as tenants
from public.tenant_list_v
where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
group by display_label
order by display_label;
