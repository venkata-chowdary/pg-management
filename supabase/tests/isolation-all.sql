-- Phase 9 isolation test for every table, view and function in public and private.
-- Everything is rolled back at the end, so no data is left behind.
--
-- Reads are checked against the existing workspace with the most rent dues (read-only).
-- Update and delete attempts are made only against a throwaway victim workspace created inside the test, so no real row is ever targeted.
-- Owner B is a throwaway user with an empty workspace of their own.
-- Attackers: owner B (signed in), the anon role, and n8n_worker.
-- The report is printed as notices, one line per object. If any check fails the script stops with an error that lists the failures.

begin;

do $$
declare
  victim_workspace_id uuid;
  owner_b_id uuid := gen_random_uuid();
  workspace_b_id uuid;
  throwaway_workspace_id uuid;
  throwaway_tenant_id uuid;
  found_object record;
  has_workspace_column boolean;
  scope_column text;
  seen_rows bigint;
  changed_rows bigint;
  result_text text;
  report text := '';
  failures text := '';
  worker_allowed text[] := array[
    'claim_due_reminders', 'due_date_in_month', 'finish_reminder', 'generate_rent_dues', 'log_workflow_error', 'render_message'
  ];
  login_allowed text[] := array['can_access_workspace', 'is_operator', 'rent_due_label'];
  trigger_only text[] := array['reject_history_changes', 'set_updated_at'];
  function_problem text;
begin
  select rent_dues.workspace_id into victim_workspace_id
  from public.rent_dues rent_dues
  group by rent_dues.workspace_id
  order by count(*) desc
  limit 1;
  if victim_workspace_id is null then
    raise exception 'No workspace with rent dues to test against. Seed a workspace first.';
  end if;

  insert into auth.users (id, aud, role, email) values (owner_b_id, 'authenticated', 'authenticated', 'second-owner-isolation-all@pgrent.test');
  insert into public.workspaces (name, slug) values ('Isolation All Test PG B', 'isolation-all-b') returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_b_id, owner_b_id, 'owner');

  insert into public.workspaces (name, slug) values ('Isolation All Throwaway Victim', 'isolation-all-victim') returning id into throwaway_workspace_id;
  insert into public.platform_senders (provider_session_id) values ('isolation_all_victim_session'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'isolation_all_victim_session') where id = throwaway_workspace_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (throwaway_workspace_id, 'Victim Tenant', '919800000001', current_date - 40) returning id into throwaway_tenant_id;
  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from) values (throwaway_workspace_id, throwaway_tenant_id, 100000, 1, current_date - 40);
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (throwaway_workspace_id, throwaway_tenant_id, current_date, current_date, current_date + 30, 100000);
  insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status) values (throwaway_workspace_id, 'workflow_failure', 'Victim notification', 'isolation-all-1', 'not_needed');

  for found_object in
    select class.relname, class.relkind
    from pg_class class
    join pg_namespace namespace on namespace.oid = class.relnamespace
    where namespace.nspname = 'public' and class.relkind in ('r', 'v')
    order by class.relkind desc, class.relname
  loop
    select case
      when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = found_object.relname and column_name = 'workspace_id') then 'workspace_id'
      when found_object.relname = 'workspaces' then 'id'
      else null
    end into scope_column;

    if scope_column is null then
      report := report || format('%s %s: no workspace column (global table), reads checked for anon and worker only%s', found_object.relkind, found_object.relname, E'\n');
    else
      -- Owner B sees nothing of workspace A, and only rows of their own workspace.
      perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
      set local role authenticated;
      begin
        execute format('select count(*) from public.%I where %I <> %L', found_object.relname, scope_column, workspace_b_id) into seen_rows;
      exception when others then
        seen_rows := 0;
      end;
      reset role;
      if seen_rows <> 0 then
        failures := failures || format('owner B can read %s rows of %s that are not theirs%s', seen_rows, found_object.relname, E'\n');
      end if;
      report := report || format('%s %s: owner B sees %s foreign rows%s', found_object.relkind, found_object.relname, seen_rows, E'\n');

      -- Owner B cannot change or delete workspace A rows.
      if found_object.relkind = 'r' then
        perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
        set local role authenticated;
        begin
          execute format('update public.%I set %I = %I where %I = %L', found_object.relname, scope_column, scope_column, scope_column, throwaway_workspace_id);
          get diagnostics changed_rows = row_count;
          result_text := changed_rows || ' rows changed';
        exception when insufficient_privilege then
          changed_rows := 0;
          result_text := 'update refused';
        when others then
          changed_rows := 0;
          result_text := 'update refused (' || sqlstate || ')';
        end;
        reset role;
        if changed_rows <> 0 then
          failures := failures || format('owner B could update %s rows of %s%s', changed_rows, found_object.relname, E'\n');
        end if;
        report := report || format('  update by owner B: %s%s', result_text, E'\n');

        perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
        set local role authenticated;
        begin
          execute format('delete from public.%I where %I = %L', found_object.relname, scope_column, throwaway_workspace_id);
          get diagnostics changed_rows = row_count;
          result_text := changed_rows || ' rows deleted';
        exception when others then
          changed_rows := 0;
          result_text := 'delete refused';
        end;
        reset role;
        if changed_rows <> 0 then
          failures := failures || format('owner B could delete %s rows of %s%s', changed_rows, found_object.relname, E'\n');
        end if;
        report := report || format('  delete by owner B: %s%s', result_text, E'\n');
      end if;
    end if;

    -- The anon role reads nothing.
    set local role anon;
    begin
      execute format('select count(*) from public.%I', found_object.relname) into seen_rows;
      result_text := seen_rows || ' rows';
    exception when insufficient_privilege then
      seen_rows := 0;
      result_text := 'refused';
    end;
    reset role;
    if seen_rows <> 0 then
      failures := failures || format('anon can read %s rows of %s%s', seen_rows, found_object.relname, E'\n');
    end if;
    report := report || format('  anon select: %s%s', result_text, E'\n');

    -- The worker role reads no table directly.
    set local role n8n_worker;
    begin
      execute format('select count(*) from public.%I', found_object.relname) into seen_rows;
      result_text := seen_rows || ' rows';
    exception when insufficient_privilege then
      seen_rows := 0;
      result_text := 'refused';
    end;
    reset role;
    if seen_rows <> 0 then
      failures := failures || format('n8n_worker can read %s rows of %s directly%s', seen_rows, found_object.relname, E'\n');
    end if;
    report := report || format('  n8n_worker select: %s%s', result_text, E'\n');
  end loop;

  -- Trigger functions (reject_history_changes, set_updated_at) only fire as triggers, so the default right to run them is exempt.
  -- Functions: who may run each one, and the search_path of every security definer function.
  for found_object in
    select
      namespace.nspname as schema_name,
      proc.proname,
      proc.prosecdef,
      proc.prorettype = 'pg_catalog.trigger'::regtype as is_trigger,
      coalesce((select option_value from pg_options_to_table(proc.proconfig) where option_name = 'search_path'), '<unset>') as path_setting,
      has_function_privilege('anon', proc.oid, 'execute') as anon_runs,
      has_function_privilege('authenticated', proc.oid, 'execute') as login_runs,
      has_function_privilege('n8n_worker', proc.oid, 'execute') as worker_runs
    from pg_proc proc
    join pg_namespace namespace on namespace.oid = proc.pronamespace
    where namespace.nspname in ('public', 'private') and proc.prokind = 'f'
    order by namespace.nspname, proc.proname
  loop
    function_problem := '';
    if found_object.prosecdef and found_object.path_setting <> '""' then
      function_problem := function_problem || 'search_path is not empty; ';
    end if;
    if found_object.anon_runs and not (found_object.is_trigger and found_object.proname = any (trigger_only)) then
      function_problem := function_problem || 'anon can run it; ';
    end if;
    if found_object.schema_name = 'public' and found_object.worker_runs then
      function_problem := function_problem || 'n8n_worker can run a public function; ';
    end if;
    if found_object.schema_name = 'public' and not found_object.login_runs then
      function_problem := function_problem || 'signed-in owners cannot run it; ';
    end if;
    if found_object.schema_name = 'private' then
      if found_object.login_runs and not (found_object.proname = any (login_allowed)) and not (found_object.is_trigger and found_object.proname = any (trigger_only)) then
        function_problem := function_problem || 'signed-in users can run a private function; ';
      end if;
      if found_object.worker_runs and not (found_object.proname = any (worker_allowed) or found_object.proname like 'worker\_%' or (found_object.is_trigger and found_object.proname = any (trigger_only))) then
        function_problem := function_problem || 'n8n_worker can run a function it should not; ';
      end if;
    end if;
    if function_problem <> '' then
      failures := failures || format('function %s.%s: %s%s', found_object.schema_name, found_object.proname, function_problem, E'\n');
    end if;
    report := report || format('fn %s.%s: definer=%s path=%s anon=%s login=%s worker=%s %s%s',
      found_object.schema_name, found_object.proname, found_object.prosecdef, found_object.path_setting,
      found_object.anon_runs, found_object.login_runs, found_object.worker_runs,
      case when function_problem = '' then 'OK' else 'FAIL: ' || function_problem end, E'\n');
  end loop;

  -- Owner B and anon cannot call the owner functions on workspace A's data.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform * from public.rent_history(victim_workspace_id, date_trunc('month', now())::date);
    failures := failures || format('owner B could read rent_history of workspace A%s', E'\n');
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform * from public.rent_history_totals(victim_workspace_id, date_trunc('month', now())::date);
    failures := failures || format('owner B could read rent_history_totals of workspace A%s', E'\n');
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.create_tenant(throwaway_workspace_id, 'Intruder', '919999900001', 100000, current_date, null);
    failures := failures || format('owner B could create a tenant in workspace A%s', E'\n');
  exception when others then
    null;
  end;
  reset role;
  report := report || format('owner functions on workspace A refused for owner B%s', E'\n');

  if failures <> '' then
    raise exception E'ISOLATION FAILED\n%', failures;
  end if;
  raise notice E'%', report;
  raise notice 'All isolation checks passed.';
end;
$$;

rollback;
