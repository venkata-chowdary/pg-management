-- Phase 8 test. Run after migration 12. Everything is rolled back at the end.
-- Owner A is the real login chowdaryimmanni@gmail.com. Owner B is a throwaway user created inside the test.
-- A failed check stops with an error that names the check.

begin;

do $$
declare
  owner_a_email text := 'chowdaryimmanni@gmail.com';
  owner_a_id uuid;
  owner_b_id uuid;
  workspace_a_id uuid;
  workspace_b_id uuid;
  counted bigint;
  audit_before bigint;
  saved record;
  overview record;
  record_result text;
  bad_value record;
  rejected boolean;
begin
  select id into owner_a_id from auth.users where lower(email) = lower(owner_a_email);
  if owner_a_id is null then
    raise exception 'No login found for %', owner_a_email;
  end if;

  owner_b_id := gen_random_uuid();
  insert into auth.users (id, aud, role, email) values (owner_b_id, 'authenticated', 'authenticated', 'second-owner-phase8-test@pgrent.test');

  insert into public.workspaces (name, slug, owner_phone) values ('Settings Test PG A', 'settings-test-a', '919400000000') returning id into workspace_a_id;
  insert into public.workspaces (name, slug, owner_phone) values ('Settings Test PG B', 'settings-test-b', '919400000009') returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_a_id, 'owner'), (workspace_b_id, owner_b_id, 'owner');
  insert into public.platform_senders (provider_session_id, phone) values ('settings_session_a', '919888800001'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'settings_session_a') where id = workspace_a_id;
  insert into public.platform_senders (provider_session_id) values ('settings_session_b'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'settings_session_b') where id = workspace_b_id;

  -- Owner A may already own other workspaces; the test points the function at the oldest one,
  -- so make the test workspace the oldest membership for A.
  update public.memberships set created_at = '2000-01-01' where workspace_id = workspace_a_id and user_id = owner_a_id;
  update public.memberships set created_at = '2000-01-01' where workspace_id = workspace_b_id and user_id = owner_b_id;

  -- 1. Bad values are refused with a clear message and change nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into audit_before from public.audit_events where workspace_id = workspace_a_id;

  for bad_value in
    select * from (values
      ('offset below -7', array[-8, 0]::smallint[], time '09:00', time '20:00', 3::smallint, 'Each day must be between 7 days before and 14 days after the due date.'),
      ('offset above 14', array[0, 15]::smallint[], time '09:00', time '20:00', 3::smallint, 'Each day must be between 7 days before and 14 days after the due date.'),
      ('five days', array[-3, -1, 0, 2, 4]::smallint[], time '09:00', time '20:00', 3::smallint, 'Pick between 1 and 4 reminder days.'),
      ('no days', array[]::smallint[], time '09:00', time '20:00', 3::smallint, 'Pick between 1 and 4 reminder days.'),
      ('duplicate day', array[0, 2, 2]::smallint[], time '09:00', time '20:00', 3::smallint, 'Each day can be used once.'),
      ('reversed window', array[0, 2]::smallint[], time '20:00', time '09:00', 3::smallint, 'End time must be after start time.'),
      ('equal window', array[0, 2]::smallint[], time '09:00', time '09:00', 3::smallint, 'End time must be after start time.'),
      ('too early', array[0, 2]::smallint[], time '05:00', time '20:00', 3::smallint, 'Times must be between 6:00 AM and 10:00 PM.'),
      ('too late', array[0, 2]::smallint[], time '09:00', time '23:00', 3::smallint, 'Times must be between 6:00 AM and 10:00 PM.'),
      ('grace 31', array[0, 2]::smallint[], time '09:00', time '20:00', 31::smallint, 'Grace period must be between 0 and 30 days.'),
      ('grace -1', array[0, 2]::smallint[], time '09:00', time '20:00', (-1)::smallint, 'Grace period must be between 0 and 30 days.')
    ) as cases (label, offsets, window_start, window_end, grace, expected_message)
  loop
    rejected := false;
    begin
      perform * from public.update_reminder_settings(bad_value.offsets, bad_value.window_start, bad_value.window_end, bad_value.grace);
    exception when others then
      rejected := true;
      if sqlerrm <> bad_value.expected_message then
        raise exception 'check 1 failed: % gave message "%", expected "%"', bad_value.label, sqlerrm, bad_value.expected_message;
      end if;
    end;
    if not rejected then raise exception 'check 1 failed: % was accepted', bad_value.label; end if;
  end loop;
  reset role;

  select count(*) into counted from public.workspaces
  where id = workspace_a_id and reminder_offsets = '{-1,0,2,4}' and send_window_start = '09:00' and send_window_end = '20:00' and grace_days = 3;
  if counted <> 1 then raise exception 'check 1 failed: a refused call changed the settings'; end if;
  select count(*) into counted from public.audit_events where workspace_id = workspace_a_id;
  if counted <> audit_before then raise exception 'check 1 failed: a refused call wrote an audit row'; end if;

  -- 2. A good change is saved sorted, and the audit row holds the old and the new values.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into saved from public.update_reminder_settings(array[5, -2, 0]::smallint[], time '08:00', time '21:30', 7::smallint);
  reset role;
  if saved.reminder_offsets <> '{-2,0,5}' or saved.grace_days <> 7 then raise exception 'check 2 failed: returned % / %', saved.reminder_offsets, saved.grace_days; end if;
  select count(*) into counted from public.workspaces
  where id = workspace_a_id and reminder_offsets = '{-2,0,5}' and send_window_start = '08:00' and send_window_end = '21:30' and grace_days = 7;
  if counted <> 1 then raise exception 'check 2 failed: the settings were not saved sorted'; end if;
  select count(*) into counted from public.audit_events
  where workspace_id = workspace_a_id and actor_user_id = owner_a_id and actor_kind = 'owner' and action = 'reminder_settings_changed'
    and details -> 'old' ->> 'grace_days' = '3' and details -> 'new' ->> 'grace_days' = '7'
    and details -> 'old' -> 'reminder_offsets' = '[-1,0,2,4]'::jsonb and details -> 'new' -> 'reminder_offsets' = '[-2,0,5]'::jsonb;
  if counted <> 1 then raise exception 'check 2 failed: expected one audit row with old and new values, got %', counted; end if;

  -- Saving the same values again writes no second audit row.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform * from public.update_reminder_settings(array[-2, 0, 5]::smallint[], time '08:00', time '21:30', 7::smallint);
  reset role;
  select count(*) into counted from public.audit_events where workspace_id = workspace_a_id and action = 'reminder_settings_changed';
  if counted <> 1 then raise exception 'check 2 failed: saving the same values wrote another audit row'; end if;

  -- 3. Owner B sees and changes only workspace B.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into overview from public.settings_overview();
  if overview.workspace_id <> workspace_b_id or overview.grace_days <> 3 then
    raise exception 'check 3 failed: owner B overview shows workspace % grace %', overview.workspace_id, overview.grace_days;
  end if;
  perform * from public.update_reminder_settings(array[1]::smallint[], time '10:00', time '12:00', 1::smallint);
  reset role;
  select count(*) into counted from public.workspaces where id = workspace_a_id and grace_days = 7 and reminder_offsets = '{-2,0,5}';
  if counted <> 1 then raise exception 'check 3 failed: owner B changed workspace A'; end if;
  select count(*) into counted from public.workspaces where id = workspace_b_id and grace_days = 1;
  if counted <> 1 then raise exception 'check 3 failed: owner B change did not land on workspace B'; end if;
  select count(*) into counted from public.audit_events where workspace_id = workspace_a_id and actor_user_id = owner_b_id;
  if counted <> 0 then raise exception 'check 3 failed: owner B wrote an audit row in workspace A'; end if;

  begin
    set local role anon;
    perform * from public.settings_overview();
    raise exception 'check 3 failed: anon could read the settings overview';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  begin
    set local role authenticated;
    perform * from private.worker_record_connection_status('settings_session_a', 'disconnected');
    raise exception 'check 3 failed: a signed-in owner could call a worker function';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- 4. Overview returns the one workspace, and nothing of the other.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into overview from public.settings_overview();
  reset role;
  if overview.workspace_id <> workspace_a_id or overview.sender_status <> 'active' or overview.sender_phone <> '919888800001' or overview.send_window_end <> '21:30' then
    raise exception 'check 4 failed: overview shows the wrong workspace or values';
  end if;

  -- 5. The disconnect notification is created once per outage; a repeat check adds none; reconnecting resolves it.
  record_result := private.worker_record_connection_status('settings_session_a', 'disconnected');
  if record_result <> 'disconnected' then raise exception 'check 5 failed: first disconnect returned %', record_result; end if;
  record_result := private.worker_record_connection_status('settings_session_a', 'disconnected');
  if record_result <> 'unchanged' then raise exception 'check 5 failed: repeat disconnect returned %', record_result; end if;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'messaging_paused';
  if counted <> 1 then raise exception 'check 5 failed: % disconnect notifications after two checks, expected 1', counted; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if not public.messaging_is_down() then raise exception 'check 5 failed: banner function says messaging is fine during an outage'; end if;
  reset role;

  record_result := private.worker_record_connection_status('settings_session_a', 'connected');
  if record_result <> 'connected' then raise exception 'check 5 failed: reconnect returned %', record_result; end if;
  record_result := private.worker_record_connection_status('settings_session_a', 'connected');
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'messaging_paused';
  if counted <> 1 then raise exception 'check 5 failed: reconnecting created a notification'; end if;
  select count(*) into counted from public.platform_senders where provider_session_id = 'settings_session_a' and status = 'active' and disconnected_since is null;
  if counted <> 1 then raise exception 'check 5 failed: the outage was not resolved'; end if;

  -- A second outage is a new notification, once.
  perform pg_sleep(1.1);
  perform private.worker_record_connection_status('settings_session_a', 'disconnected');
  perform private.worker_record_connection_status('settings_session_a', 'disconnected');
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'messaging_paused';
  if counted <> 2 then raise exception 'check 5 failed: % notifications after a second outage, expected 2', counted; end if;

  -- A status that is not connected or disconnected is refused, so "could not check" can never be saved as a disconnect.
  begin
    perform private.worker_record_connection_status('settings_session_a', 'unknown');
    raise exception 'check 5 failed: an unknown status was accepted';
  exception when others then
    if sqlerrm not like 'Status must be%' then raise; end if;
  end;

  raise notice 'Phase 8 checks passed.';
end;
$$;

rollback;
