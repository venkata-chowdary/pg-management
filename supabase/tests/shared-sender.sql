-- Shared Vency sender test. Run after migration 14. Everything is rolled back at the end, so no data is left behind.
-- A failed check stops with an error that names the check.

begin;

do $$
declare
  workspace_a_id uuid;
  workspace_b_id uuid;
  workspace_c_id uuid;
  workspace_d_id uuid;
  tenant_a_id uuid;
  tenant_b_id uuid;
  due_a_id uuid;
  owner_id uuid := gen_random_uuid();
  plan_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  counted bigint;
  claimed record;
  text_a text;
  text_b text;
  outcome text;
  failure_message text;
begin
  select id into plan_id from public.subscription_plans order by active_tenant_limit desc limit 1;

  insert into public.platform_senders (provider_session_id, phone) values ('shared_test_session', '919888800000');

  insert into public.workspaces (name, slug, display_name, signature, send_window_start, send_window_end, sender_id)
  values ('Shared Test A', 'shared-test-a', 'Sunrise Boys', '— Team Sunrise', '00:00', '23:59:59', (select id from public.platform_senders where provider_session_id = 'shared_test_session'))
  returning id into workspace_a_id;
  insert into public.workspaces (name, slug, payment_instructions, send_window_start, send_window_end, sender_id)
  values ('Shared Test B', 'shared-test-b', 'Pay to UPI abc@bank', '00:00', '23:59:59', (select id from public.platform_senders where provider_session_id = 'shared_test_session'))
  returning id into workspace_b_id;
  insert into public.workspaces (name, slug, status, send_window_start, send_window_end, sender_id)
  values ('Shared Test C Suspended', 'shared-test-c', 'suspended', '00:00', '23:59:59', (select id from public.platform_senders where provider_session_id = 'shared_test_session'))
  returning id into workspace_c_id;
  insert into public.workspaces (name, slug, send_window_start, send_window_end, sender_id)
  values ('Shared Test D Expired', 'shared-test-d', '00:00', '23:59:59', (select id from public.platform_senders where provider_session_id = 'shared_test_session'))
  returning id into workspace_d_id;

  insert into public.subscriptions (workspace_id, plan_id, expires_at) values
    (workspace_a_id, plan_id, now() + interval '30 days'),
    (workspace_b_id, plan_id, now() + interval '30 days'),
    (workspace_c_id, plan_id, now() + interval '30 days'),
    (workspace_d_id, plan_id, now() - interval '1 day');

  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Tenant Alpha', '919777700001', today - 40) returning id into tenant_a_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_b_id, 'Tenant Bravo', '919777700002', today - 40) returning id into tenant_b_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_c_id, 'Tenant Charlie', '919777700003', today - 40);
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_d_id, 'Tenant Delta', '919777700004', today - 40);
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor)
  select workspace_id, id, today, today, today + 30, 800000 from public.tenants where workspace_id in (workspace_a_id, workspace_b_id, workspace_c_id, workspace_d_id);
  select id into due_a_id from public.rent_dues where tenant_id = tenant_a_id;

  -- 1. The same phone cannot be active in two PGs. After a tenant moves out, the number can be used again.
  begin
    insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_b_id, 'Duplicate', '919777700001', today - 10);
    raise exception 'check 1 failed: the same phone became active in two PGs';
  exception when unique_violation then
    null;
  end;
  update public.tenants set status = 'inactive', move_out_date = today where phone = '919777700004';
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Reused Number', '919777700004', today - 10);

  -- 2. The owner form gets a plain message for a number that belongs to another PG, and no PG name leaks.
  insert into auth.users (id, aud, role, email) values (owner_id, 'authenticated', 'authenticated', 'shared-sender-test-owner@pgrent.test');
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_id, 'owner');
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  begin
    perform public.create_tenant(workspace_a_id, 'Someone', '9777700002', 800000, today, null);
    raise exception 'check 2 failed: a number from another PG was accepted';
  exception when others then
    failure_message := sqlerrm;
  end;
  if failure_message <> 'This number is already linked to another PG.' then
    raise exception 'check 2 failed: wrong message: %', failure_message;
  end if;
  begin
    perform public.create_tenant(workspace_a_id, 'Someone', '9777700001', 800000, today, null);
    raise exception 'check 2 failed: a number from the same PG was accepted';
  exception when others then
    failure_message := sqlerrm;
  end;
  if failure_message <> 'An active tenant already uses this number.' then
    raise exception 'check 2 failed: wrong same-PG message: %', failure_message;
  end if;
  begin
    perform public.update_tenant(tenant_a_id, 'Tenant Alpha', '9777700002', null);
    raise exception 'check 2 failed: update moved a tenant onto another PG number';
  exception when others then
    failure_message := sqlerrm;
  end;
  if failure_message <> 'This number is already linked to another PG.' then
    raise exception 'check 2 failed: wrong update message: %', failure_message;
  end if;
  reset role;

  -- 3. Owners cannot read the sender table or run the render and switch functions.
  if has_table_privilege('authenticated', 'public.platform_senders', 'select')
    or has_table_privilege('anon', 'public.platform_senders', 'select') then
    raise exception 'check 3 failed: a login can read platform_senders';
  end if;
  if has_function_privilege('authenticated', 'private.render_message(text, uuid, jsonb)', 'execute')
    or has_function_privilege('authenticated', 'private.set_sender_status(text, text)', 'execute')
    or has_function_privilege('n8n_worker', 'private.set_sender_status(text, text)', 'execute') then
    raise exception 'check 3 failed: render or the pause switch is open to the wrong role';
  end if;

  -- 4. A paused sender sends nothing for any PG. Owners of the active PGs are told.
  outcome := private.set_sender_status('shared_test_session', 'paused');
  if outcome <> 'paused' then raise exception 'check 4 failed: pause returned %', outcome; end if;
  select count(*) into counted from private.claim_due_reminders(500) where session_id = 'shared_test_session';
  if counted <> 0 then raise exception 'check 4 failed: a paused sender still claimed % reminders', counted; end if;
  select count(*) into counted from public.notifications where kind = 'messaging_paused' and workspace_id in (workspace_a_id, workspace_b_id);
  if counted <> 2 then raise exception 'check 4 failed: expected 2 pause notices, got %', counted; end if;
  select count(*) into counted from public.notifications where kind = 'messaging_paused' and workspace_id in (workspace_c_id, workspace_d_id) and workspace_id = workspace_c_id;
  if counted <> 0 then raise exception 'check 4 failed: a suspended PG got a pause notice'; end if;
  select count(*) into counted from private.worker_receive_message('shared_test_session', '919777700001', 'paused-1', 'text', 'hi') where action <> 'nothing';
  if counted <> 0 then raise exception 'check 4 failed: a paused sender replied to a tenant'; end if;

  -- 5. After the resume, the queued reminders go out once. A suspended PG and an expired subscription send nothing.
  outcome := private.set_sender_status('shared_test_session', 'active');
  if outcome <> 'active' then raise exception 'check 5 failed: resume returned %', outcome; end if;
  select count(*) into counted from private.claim_due_reminders(500) where workspace_id in (workspace_c_id, workspace_d_id);
  if counted <> 0 then raise exception 'check 5 failed: suspended or expired PG was claimed'; end if;
  select message_text into text_a from private.claim_due_reminders(500) where workspace_id in (workspace_a_id, workspace_b_id) limit 1;
  if text_a is not null then
    raise exception 'check 5 failed: reminders claimed on a later call were already claimed (double send)';
  end if;

  -- 6. Branding and text. Reset the claims so the texts can be read, then render again.
  delete from public.reminder_events where workspace_id in (workspace_a_id, workspace_b_id);
  select max(message_text) filter (where workspace_id = workspace_a_id), max(message_text) filter (where workspace_id = workspace_b_id)
  into text_a, text_b from private.claim_due_reminders(500);
  if text_a is null or text_b is null then raise exception 'check 6 failed: reminders were not claimed after resume'; end if;
  if text_a not like '*Sunrise Boys*%' or text_a not like '%Hi Tenant Alpha, your rent of ₹8,000 is due today%' or text_a not like '%— Team Sunrise' then
    raise exception 'check 6 failed: PG A text is wrong: %', text_a;
  end if;
  if text_b not like '*Shared Test B*%' or text_b not like '%Pay to UPI abc@bank%' or text_b not like '%— Shared Test B' then
    raise exception 'check 6 failed: PG B text is wrong: %', text_b;
  end if;
  if text_a like '%Shared Test B%' or text_b like '%Sunrise%' then
    raise exception 'check 6 failed: one PG name leaked into the other PG text';
  end if;

  -- 7. A payment confirmation is branded when it is claimed, and waits while the sender is paused.
  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, delivery_status)
  values (workspace_a_id, tenant_a_id, due_a_id, 'out', 'payment_confirmed', 'queued text', 'queued');
  perform private.set_sender_status('shared_test_session', 'paused');
  select count(*) into counted from private.worker_claim_confirmation_messages(100) where session_id = 'shared_test_session';
  if counted <> 0 then raise exception 'check 7 failed: a paused sender claimed a confirmation'; end if;
  perform private.set_sender_status('shared_test_session', 'active');
  select * into claimed from private.worker_claim_confirmation_messages(100) where session_id = 'shared_test_session' and phone = '919777700001';
  if claimed.message_text is null or claimed.message_text not like '*Sunrise Boys*%Thank you Tenant Alpha, your payment of ₹8,000 is confirmed.%— Team Sunrise' then
    raise exception 'check 7 failed: confirmation text is wrong: %', claimed.message_text;
  end if;
  select count(*) into counted from private.worker_claim_confirmation_messages(100) where phone = '919777700001';
  if counted <> 0 then raise exception 'check 7 failed: a confirmation was claimed twice'; end if;

  -- 8. Health check: a disconnect pauses sending and tells owners once. A reconnect resumes only a disconnected sender.
  if private.worker_record_connection_status('shared_test_session', 'disconnected') <> 'disconnected' then raise exception 'check 8 failed: disconnect not recorded'; end if;
  if private.worker_record_connection_status('shared_test_session', 'disconnected') <> 'unchanged' then raise exception 'check 8 failed: second disconnect was not ignored'; end if;
  if (select status from public.platform_senders where provider_session_id = 'shared_test_session') <> 'disconnected' then raise exception 'check 8 failed: status is not disconnected'; end if;
  select count(*) into counted from private.claim_due_reminders(500) where session_id = 'shared_test_session';
  if counted <> 0 then raise exception 'check 8 failed: a disconnected sender sent reminders'; end if;
  if private.worker_record_connection_status('shared_test_session', 'connected') <> 'connected' then raise exception 'check 8 failed: reconnect not recorded'; end if;
  if (select status from public.platform_senders where provider_session_id = 'shared_test_session') <> 'active' then raise exception 'check 8 failed: sender did not resume'; end if;
  perform private.set_sender_status('shared_test_session', 'paused');
  if private.worker_record_connection_status('shared_test_session', 'connected') <> 'unchanged' then raise exception 'check 8 failed: health check overrode the operator pause'; end if;
  if (select status from public.platform_senders where provider_session_id = 'shared_test_session') <> 'paused' then raise exception 'check 8 failed: operator pause was lost'; end if;
  if private.worker_record_connection_status('no_such_session', 'connected') <> 'unknown_session' then raise exception 'check 8 failed: unknown session not reported'; end if;

  raise notice 'All shared sender checks passed.';
end;
$$;

rollback;
