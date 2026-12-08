-- Phase 2 isolation test. Run after migration 4.
-- Owner A is the real login chowdaryimmanni@gmail.com (not a platform operator). Owner B is a throwaway user created inside the test and rolled back.
-- It builds two test workspaces with a plan limit of 2, then checks everything as each owner.
-- Everything is rolled back at the end, so no data is left behind. A failed check stops with an error.

begin;

do $$
declare
  owner_a_email text := 'chowdaryimmanni@gmail.com';  -- first test owner: the login that owns Sunrise Boys PG

  owner_a_id uuid;
  owner_b_id uuid;
  workspace_a_id uuid;
  workspace_b_id uuid;
  test_plan_id uuid;
  first_tenant_id uuid;
  second_tenant_id uuid;
  caught text;
  counted bigint;
  workspace_today date := (now() at time zone 'Asia/Kolkata')::date;
  terms_before jsonb;
  terms_after jsonb;
  dues_before jsonb;
  dues_after jsonb;
  tenant_counts_row record;
begin
  select id into owner_a_id from auth.users where lower(email) = lower(owner_a_email);
  if owner_a_id is null then
    raise exception 'No login found for %', owner_a_email;
  end if;
  if exists (select 1 from public.platform_operators where user_id = owner_a_id) then
    raise exception 'The test owner must not be a platform operator';
  end if;

  owner_b_id := gen_random_uuid();
  insert into auth.users (id, aud, role, email)
  values (owner_b_id, 'authenticated', 'authenticated', 'second-owner-isolation-test@pgrent.test');

  insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor)
  values ('isolation-test-2', 'Isolation test plan', 2, 0)
  returning id into test_plan_id;

  insert into public.workspaces (name, slug) values ('Isolation Test PG A', 'isolation-test-a') returning id into workspace_a_id;
  insert into public.workspaces (name, slug) values ('Isolation Test PG B', 'isolation-test-b') returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_a_id, 'owner'), (workspace_b_id, owner_b_id, 'owner');
  insert into public.subscriptions (workspace_id, plan_id, expires_at)
  values (workspace_a_id, test_plan_id, now() + interval '1 year'), (workspace_b_id, test_plan_id, now() + interval '1 year');

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;

  first_tenant_id := public.create_tenant(workspace_a_id, '  Ramesh Iyer ', '98765 43210', 750000, workspace_today - 40, 'Room near the stairs');
  if (select phone from public.tenants where id = first_tenant_id) <> '919876543210' then
    raise exception 'create_tenant did not normalise the phone to 919876543210';
  end if;
  if (select due_day from public.tenant_rent_terms where tenant_id = first_tenant_id) <> extract(day from workspace_today - 40) then
    raise exception 'The first rent term does not use the move-in day as the due day';
  end if;
  if exists (select 1 from public.rent_dues where tenant_id = first_tenant_id) then
    raise exception 'create_tenant must not create rent dues';
  end if;

  begin
    perform public.create_tenant(workspace_a_id, 'Another Ramesh', '+91 9876543210', 800000, workspace_today, null);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'An active tenant already uses this number.' then
    raise exception 'A duplicate phone was not rejected, got: %', caught;
  end if;

  second_tenant_id := public.create_tenant(workspace_a_id, 'Suresh Menon', '9123456780', 900000, workspace_today, null);

  begin
    perform public.create_tenant(workspace_a_id, 'Karthik Nair', '9988776655', 850000, workspace_today, null);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is null or caught not like 'Your plan allows 2 active tenants%' then
    raise exception 'The plan limit was not enforced, got: %', caught;
  end if;

  select * into tenant_counts_row from public.tenant_counts(workspace_a_id);
  if tenant_counts_row.all_active <> 2 or tenant_counts_row.active_tenant_limit <> 2 then
    raise exception 'tenant_counts is wrong for workspace A: % of %', tenant_counts_row.all_active, tenant_counts_row.active_tenant_limit;
  end if;

  reset role;

  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status)
  values (workspace_a_id, first_tenant_id, workspace_today - 10, workspace_today - 10, workspace_today + 20, 750000, 'unpaid');

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into counted from public.tenant_list_v;
  if counted <> 0 then
    raise exception 'Owner B sees % tenants through tenant_list_v', counted;
  end if;
  select count(*) into counted from public.rent_dues_v;
  if counted <> 0 then
    raise exception 'Owner B sees % rent dues through rent_dues_v', counted;
  end if;
  select count(*) into counted from public.tenants;
  if counted <> 0 then
    raise exception 'Owner B reads % tenants directly', counted;
  end if;
  select count(*) into counted from public.audit_events where entity_type = 'tenant';
  if counted <> 0 then
    raise exception 'Owner B reads % tenant audit events', counted;
  end if;

  begin
    perform public.create_tenant(workspace_a_id, 'Intruder', '9000000001', 100000, workspace_today, null);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'You do not have access to this PG.' then
    raise exception 'Owner B created a tenant in workspace A, got: %', caught;
  end if;

  begin
    perform public.tenant_counts(workspace_a_id);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'You do not have access to this PG.' then
    raise exception 'Owner B read the counts of workspace A, got: %', caught;
  end if;

  begin
    perform public.update_tenant(first_tenant_id, 'Changed By B', '9876543210', null);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'Tenant not found.' then
    raise exception 'Owner B updated a tenant of workspace A, got: %', caught;
  end if;

  begin
    perform public.change_rent(first_tenant_id, 1, workspace_today + 5);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'Tenant not found.' then
    raise exception 'Owner B changed rent of a tenant in workspace A, got: %', caught;
  end if;

  begin
    perform public.set_reminders_paused(first_tenant_id, true);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'Tenant not found.' then
    raise exception 'Owner B paused reminders of a tenant in workspace A, got: %', caught;
  end if;

  begin
    perform public.deactivate_tenant(first_tenant_id, workspace_today);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'Tenant not found.' then
    raise exception 'Owner B deactivated a tenant in workspace A, got: %', caught;
  end if;

  begin
    insert into public.tenants (workspace_id, full_name, phone, move_in_date)
    values (workspace_b_id, 'Direct Insert', '919000000002', workspace_today);
    caught := null;
  exception when insufficient_privilege then
    caught := 'blocked';
  end;
  if caught is distinct from 'blocked' then
    raise exception 'A direct insert into tenants was allowed';
  end if;

  begin
    update public.tenants set full_name = 'Direct Update';
    caught := null;
  exception when insufficient_privilege then
    caught := 'blocked';
  end;
  if caught is distinct from 'blocked' then
    raise exception 'A direct update of tenants was allowed';
  end if;

  begin
    insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
    values (workspace_a_id, first_tenant_id, 1, 1, workspace_today + 1);
    caught := null;
  exception when insufficient_privilege then
    caught := 'blocked';
  end;
  if caught is distinct from 'blocked' then
    raise exception 'A direct insert into tenant_rent_terms was allowed';
  end if;

  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into counted from public.tenant_list_v where workspace_id = workspace_a_id;
  if counted <> 2 then
    raise exception 'Owner A sees % tenants through tenant_list_v, expected 2', counted;
  end if;
  if (select overdue_days from public.tenant_list_v where tenant_id = first_tenant_id) <> 7 then
    raise exception 'overdue_days is wrong: a due 10 days ago with 3 grace days should show 7';
  end if;
  if (select sort_rank from public.tenant_list_v where tenant_id = first_tenant_id) <> 2 then
    raise exception 'An unpaid due past the grace days should rank 2 (overdue)';
  end if;
  if (select display_label from public.tenant_list_v where tenant_id = first_tenant_id) <> 'overdue' then
    raise exception 'An unpaid due past the grace days should be labelled overdue';
  end if;
  if (select display_label from public.rent_dues_v where tenant_id = first_tenant_id) <> 'overdue' then
    raise exception 'rent_dues_v should label the same due overdue';
  end if;
  if private.rent_due_label('unpaid', workspace_today + 1, workspace_today, 3) <> 'upcoming'
    or private.rent_due_label('unpaid', workspace_today - 2, workspace_today, 3) <> 'due'
    or private.rent_due_label('not_verified', workspace_today - 20, workspace_today, 3) <> 'not_verified'
    or private.rent_due_label('paid', workspace_today - 20, workspace_today, 3) <> 'paid' then
    raise exception 'rent_due_label returned a wrong label';
  end if;
  if (select sort_rank from public.tenant_list_v where tenant_id = second_tenant_id) <> 6 then
    raise exception 'A tenant with no rent due should rank 6';
  end if;

  select jsonb_agg(to_jsonb(terms) order by terms.effective_from) into terms_before from public.tenant_rent_terms terms where tenant_id = first_tenant_id;
  select jsonb_agg(to_jsonb(dues) order by dues.due_date) into dues_before from public.rent_dues dues where tenant_id = first_tenant_id;

  begin
    perform public.change_rent(first_tenant_id, 800000, workspace_today - 1);
    caught := null;
  exception when others then
    caught := sqlerrm;
  end;
  if caught is distinct from 'The new rent cannot start in the past.' then
    raise exception 'A rent change in the past was not rejected, got: %', caught;
  end if;

  perform public.change_rent(first_tenant_id, 800000, workspace_today + 20);

  select jsonb_agg(to_jsonb(terms) order by terms.effective_from) into terms_after from public.tenant_rent_terms terms where tenant_id = first_tenant_id;
  select jsonb_agg(to_jsonb(dues) order by dues.due_date) into dues_after from public.rent_dues dues where tenant_id = first_tenant_id;

  if jsonb_array_length(terms_after) <> jsonb_array_length(terms_before) + 1 then
    raise exception 'change_rent should add exactly one rent term';
  end if;
  if terms_after -> 0 is distinct from terms_before -> 0 then
    raise exception 'change_rent edited the old rent term';
  end if;
  if dues_after is distinct from dues_before then
    raise exception 'change_rent changed an existing rent due';
  end if;

  perform public.set_reminders_paused(first_tenant_id, true);
  if not (select reminders_paused from public.tenant_list_v where tenant_id = first_tenant_id) then
    raise exception 'set_reminders_paused did not pause the tenant';
  end if;

  perform public.deactivate_tenant(first_tenant_id, workspace_today);
  if (select active from public.tenant_list_v where tenant_id = first_tenant_id) then
    raise exception 'deactivate_tenant did not mark the tenant inactive';
  end if;
  if (select count(*) from public.rent_dues where tenant_id = first_tenant_id) <> 1 then
    raise exception 'deactivate_tenant changed the rent dues';
  end if;
  if (select count(*) from public.tenant_rent_terms where tenant_id = first_tenant_id) <> jsonb_array_length(terms_after) then
    raise exception 'deactivate_tenant changed the rent terms';
  end if;

  select * into tenant_counts_row from public.tenant_counts(workspace_a_id);
  if tenant_counts_row.all_active <> 1 or tenant_counts_row.inactive <> 1 then
    raise exception 'tenant_counts after deactivation is wrong: % active, % inactive', tenant_counts_row.all_active, tenant_counts_row.inactive;
  end if;

  perform public.create_tenant(workspace_a_id, 'Karthik Nair', '9988776655', 850000, workspace_today, null);

  reset role;

  select count(*) into counted from public.audit_events
  where workspace_id = workspace_a_id and entity_type = 'tenant'
    and action in ('tenant_created', 'rent_changed', 'reminders_paused', 'tenant_deactivated');
  if counted < 6 then
    raise exception 'Expected an audit event for every owner write, found %', counted;
  end if;

  raise notice 'Phase 2 isolation test passed';
end
$$;

rollback;
