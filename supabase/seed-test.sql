  -- Test data only. Safe to run again: it deletes and recreates the workspace with slug 'pg-rent-test' and nothing else.
  -- Edit the three values marked EDIT, then run the whole file in the Supabase SQL Editor.
  
  do $$
  declare
    wapio_session_id text := 'bps_sess_ws_iZQmblWV8dzBhqQK6i_joQ';   -- EDIT: the session ID of the PG business WhatsApp number
    test_phone text := '918897642689';                       -- EDIT only if the test number changes (digits, with country code)
    scenario_offset integer := 0;                          -- EDIT per test. Days since the due date: -1 = due tomorrow, 0 = due today, 2 = 2 days late, 4 = 4 days late
    insert_due_directly boolean := true;                   -- EDIT: false = leave the rent due out, so the daily workflow can create it (use with scenario_offset -1 or 0)
  
    due_date_for_test date := (now() at time zone 'Asia/Kolkata')::date - scenario_offset;
    test_workspace_id uuid;
    test_plan_id uuid;
    test_tenant_id uuid;
    test_due_day integer := extract(day from due_date_for_test)::integer;
    test_move_in date := (due_date_for_test - interval '1 month')::date;
  begin
    if wapio_session_id like 'PUT-%' then
      raise exception 'Replace the Wapio session ID at the top of this file first';
    end if;
  
    delete from public.workspaces where slug = 'pg-rent-test';
  
    insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor)
    values ('test', 'Test plan', 10, 0)
    on conflict (key) do update set name = excluded.name
    returning id into test_plan_id;
  
    insert into public.workspaces (name, slug, payment_instructions, send_window_start, send_window_end)
    values ('Test PG', 'pg-rent-test', 'Please pay by UPI and send a screenshot here.', '00:00', '23:59')
    returning id into test_workspace_id;
  
    insert into public.subscriptions (workspace_id, plan_id, status, expires_at)
    values (test_workspace_id, test_plan_id, 'active', now() + interval '1 year');
  
    insert into public.platform_senders (provider, provider_session_id, status)
    values ('wapio', wapio_session_id, 'active')
    on conflict (provider, provider_session_id) do update set status = 'active';
    update public.workspaces
    set sender_id = (select id from public.platform_senders where provider = 'wapio' and provider_session_id = wapio_session_id)
    where id = test_workspace_id;
  
    insert into public.tenants (workspace_id, full_name, phone, move_in_date)
    values (test_workspace_id, 'Test Tenant', test_phone, test_move_in)
    returning id into test_tenant_id;
  
    insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
    values (test_workspace_id, test_tenant_id, 100, test_due_day, test_move_in);
  
    if insert_due_directly then
      insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor)
      values (
        test_workspace_id,
        test_tenant_id,
        due_date_for_test,
        due_date_for_test,
        private.due_date_in_month((date_trunc('month', due_date_for_test::timestamp) + interval '1 month')::date, test_due_day),
        100
      );
    end if;
  end;
  $$;
  
  select tenants.full_name, tenants.phone, tenants.move_in_date, rent_terms.due_day, rent_terms.amount_minor,
    rent_dues.due_date, rent_dues.period_start, rent_dues.period_end, rent_dues.status
  from public.tenants tenants
  join public.tenant_rent_terms rent_terms on rent_terms.tenant_id = tenants.id
  left join public.rent_dues rent_dues on rent_dues.tenant_id = tenants.id
  join public.workspaces workspaces on workspaces.id = tenants.workspace_id
  where workspaces.slug = 'pg-rent-test';
