-- Phase 7 test. Run after migration 9. Everything is rolled back at the end.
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
  tenant_not_yet_id uuid;
  tenant_overdue_id uuid;
  tenant_paid_id uuid;
  tenant_not_verified_id uuid;
  tenant_b_id uuid;
  due_not_yet_id uuid;
  due_overdue_id uuid;
  due_paid_id uuid;
  due_not_verified_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  local_time time := (now() at time zone 'Asia/Kolkata')::time;
  history_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata')::date - 4)::date;
  totals record;
  hand_expected bigint;
  hand_paid bigint;
  hand_count bigint;
  created_count bigint;
  counted bigint;
  claimed record;
  digest_text text;
  claim_count bigint;
  other_notification_id uuid;
  first_notification_id uuid;
  notification_status text;
  failure_count bigint;
begin
  select id into owner_a_id from auth.users where lower(email) = lower(owner_a_email);
  if owner_a_id is null then
    raise exception 'No login found for %', owner_a_email;
  end if;

  owner_b_id := gen_random_uuid();
  insert into auth.users (id, aud, role, email) values (owner_b_id, 'authenticated', 'authenticated', 'second-owner-phase7-test@pgrent.test');

  insert into public.workspaces (name, slug, owner_phone, send_window_start, send_window_end, grace_days)
  values ('History Test PG A', 'history-test-a', '919300000000', '00:00', '23:59', 3) returning id into workspace_a_id;
  insert into public.workspaces (name, slug, owner_phone, grace_days) values ('History Test PG B', 'history-test-b', '919300000009', 3) returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_a_id, 'owner'), (workspace_b_id, owner_b_id, 'owner');
  insert into public.platform_senders (provider_session_id) values ('history_session_a'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'history_session_a') where id = workspace_a_id;
  insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor) values ('history-test-plan', 'History test plan', 5, 0);
  insert into public.subscriptions (workspace_id, plan_id, expires_at)
  select workspace_a_id, id, now() + interval '1 year' from public.subscription_plans where key = 'history-test-plan';
  update public.workspaces set display_name = 'History PG' where id = workspace_a_id;

  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Neha Kulkarni', '919300000001', today - 60) returning id into tenant_not_yet_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Karthik Nair', '919300000002', today - 60) returning id into tenant_overdue_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Priya Deshmukh', '919300000003', today - 60) returning id into tenant_paid_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Ananya Singh', '919300000004', today - 60) returning id into tenant_not_verified_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_b_id, 'Other Owner Tenant', '919300000005', today - 60) returning id into tenant_b_id;

  -- 3 days late with a 3 day grace period: still Due. 4 days late: Overdue.
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, tenant_not_yet_id, today - 3, today - 3, today + 27, 800000) returning id into due_not_yet_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, tenant_overdue_id, today - 4, today - 4, today + 26, 850000) returning id into due_overdue_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status) values (workspace_a_id, tenant_paid_id, today - 4, today - 4, today + 26, 800000, 'paid') returning id into due_paid_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status) values (workspace_a_id, tenant_not_verified_id, today - 5, today - 5, today + 25, 900000, 'not_verified') returning id into due_not_verified_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_b_id, tenant_b_id, today - 4, today - 4, today + 26, 700000);

  insert into public.payment_confirmations (workspace_id, rent_due_id, amount_minor, method, confirmed_by) values (workspace_a_id, due_paid_id, 800000, 'owner_manual', owner_a_id);
  insert into public.payment_submissions (workspace_id, tenant_id, rent_due_id, provider_message_id, status, review_reason)
  values (workspace_a_id, tenant_not_verified_id, due_not_verified_id, 'history-test-1', 'failed', 'Read ₹7,000, rent is ₹9,000');

  -- 1. The grace notification is created once, and only for rents past the grace days (Karthik and Ananya; not Neha, not the Paid rent).
  created_count := private.worker_create_overdue_notifications();
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'grace_period_passed';
  if counted <> 2 or created_count < 2 then raise exception 'check 1 failed: expected 2 notifications for workspace A, got % (function says %)', counted, created_count; end if;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and related_rent_due_id in (due_not_yet_id, due_paid_id);
  if counted <> 0 then raise exception 'check 1 failed: a rent inside the grace period or already Paid got a notification'; end if;
  select count(*) into counted from public.rent_dues where id in (due_overdue_id, due_not_verified_id) and grace_alert_sent_at is not null;
  if counted <> 2 then raise exception 'check 1 failed: grace_alert_sent_at was not set on both rents'; end if;

  -- 2. Running it again creates nothing. A rent that turns Paid before the next run creates nothing.
  update public.rent_dues set due_date = today - 4, period_start = today - 4 where id = due_not_yet_id;
  update public.rent_dues set status = 'paid' where id = due_not_yet_id;
  created_count := private.worker_create_overdue_notifications();
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'grace_period_passed';
  if counted <> 2 or created_count <> 0 then raise exception 'check 2 failed: second run created % (total now %)', created_count, counted; end if;

  -- 3. Owner B sees none of workspace A: no notifications, no history, and the history function refuses.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id;
  if counted <> 0 then raise exception 'check 3 failed: owner B sees % notifications of workspace A', counted; end if;
  select count(*) into counted from public.rent_history_v where workspace_id = workspace_a_id;
  if counted <> 0 then raise exception 'check 3 failed: owner B sees % history rows of workspace A', counted; end if;
  begin
    perform * from public.rent_history(workspace_a_id, history_month);
    raise exception 'check 3 failed: owner B could call rent_history for workspace A';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform * from public.rent_history_totals(workspace_a_id, history_month);
    raise exception 'check 3 failed: owner B could call rent_history_totals for workspace A';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- 4. History totals equal a hand count from the rent_dues table, and the rows page and filter correctly.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into totals from public.rent_history_totals(workspace_a_id, history_month);
  reset role;
  select coalesce(sum(amount_minor), 0), count(*) into hand_expected, hand_count
  from public.rent_dues where workspace_id = workspace_a_id and due_date >= history_month and due_date < (history_month + interval '1 month')::date;
  select coalesce(sum(amount_minor), 0) into hand_paid
  from public.rent_dues where workspace_id = workspace_a_id and status = 'paid' and due_date >= history_month and due_date < (history_month + interval '1 month')::date;
  if totals.expected_minor <> hand_expected or totals.all_count <> hand_count or totals.collected_minor <> hand_paid then
    raise exception 'check 4 failed: totals % / % / %, hand count % / % / %', totals.collected_minor, totals.expected_minor, totals.all_count, hand_paid, hand_expected, hand_count;
  end if;
  if totals.all_count <> totals.paid_count + totals.not_verified_count + totals.due_count + totals.overdue_count + totals.upcoming_count then
    raise exception 'check 4 failed: label counts do not add up to all_count';
  end if;
  if totals.collected_minor + totals.not_verified_minor + totals.open_minor + totals.overdue_minor <> totals.expected_minor then
    raise exception 'check 4 failed: status amounts do not add up to expected_minor';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month, 'overdue');
  if counted <> totals.overdue_count then raise exception 'check 4 failed: overdue filter returned % rows, totals say %', counted, totals.overdue_count; end if;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month, 'all', null, 'karthik');
  if counted > 1 then raise exception 'check 4 failed: search returned % rows for Karthik', counted; end if;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month, 'all', tenant_overdue_id);
  if counted > 1 then raise exception 'check 4 failed: tenant filter returned % rows', counted; end if;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month, 'all', null, null, 1, 0);
  if counted <> 1 then raise exception 'check 4 failed: a page of 1 returned % rows', counted; end if;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month) where source = 'You' and paid_on is null;
  if counted <> 0 then raise exception 'check 4 failed: a row marked by the owner has no paid date'; end if;
  select count(*) into counted from public.rent_history(workspace_a_id, history_month) where display_label = 'not_verified' and reason is null;
  if counted <> 0 then raise exception 'check 4 failed: a Not verified row has no reason'; end if;
  reset role;

  -- 5. Mark read affects only the caller's workspace.
  insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status)
  values (workspace_b_id, 'workflow_failure', 'Other workspace notification', 'phase7-b-1', 'not_needed') returning id into other_notification_id;
  select id into first_notification_id from public.notifications where workspace_id = workspace_a_id and kind = 'grace_period_passed' order by created_at, id limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  counted := public.mark_notifications_read(array[first_notification_id]);
  if counted <> 0 then raise exception 'check 5 failed: owner B marked % of workspace A read', counted; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  counted := public.mark_notifications_read(array[first_notification_id, other_notification_id]);
  if counted <> 1 then raise exception 'check 5 failed: owner A marked % read, expected 1', counted; end if;
  reset role;
  select count(*) into counted from public.notifications where id = other_notification_id and read_at is null;
  if counted <> 1 then raise exception 'check 5 failed: owner A marked a notification of workspace B read'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  counted := public.mark_all_notifications_read();
  if counted <> 2 then raise exception 'check 5 failed: owner B mark all changed % rows, expected 2 (its own overdue notice and the test one)', counted; end if;
  reset role;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and read_at is null;
  if counted <> 1 then raise exception 'check 5 failed: owner B mark all changed workspace A (% unread left, expected 1)', counted; end if;

  begin
    set local role anon;
    perform public.mark_all_notifications_read();
    raise exception 'check 5 failed: anon could mark notifications read';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- 6. Claiming twice returns the one digest once, with one message for both tenants.
  if true then
    select count(*), max(message_text) into claim_count, digest_text from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 1 then raise exception 'check 6 failed: first claim returned % rows, expected 1', claim_count; end if;
    if digest_text not like '*History PG*%2 tenants are overdue%' then raise exception 'check 6 failed: digest text is wrong: %', digest_text; end if;
    select count(*) into claim_count from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 0 then raise exception 'check 6 failed: second claim returned % rows, expected 0', claim_count; end if;
    select * into claimed from public.notifications where workspace_id = workspace_a_id and whatsapp_status = 'sending' limit 1;
    select count(distinct whatsapp_batch_id) into counted from public.notifications where workspace_id = workspace_a_id and whatsapp_status = 'sending';
    if counted <> 1 then raise exception 'check 6 failed: % batches for one workspace', counted; end if;

    -- 7. A failed send goes back to pending, tries up to 3 times, then writes one workflow_failure notification and stops.
    perform private.worker_mark_notification_failed(claimed.whatsapp_batch_id, 'test failure 1');
    select count(*) into claim_count from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 1 then raise exception 'check 7 failed: retry 2 was not claimed'; end if;
    perform private.worker_mark_notification_failed(claimed.whatsapp_batch_id, 'test failure 2');
    select count(*) into claim_count from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 1 then raise exception 'check 7 failed: retry 3 was not claimed'; end if;
    perform private.worker_mark_notification_failed(claimed.whatsapp_batch_id, 'test failure 3');
    select count(*) into counted from public.notifications where workspace_id = workspace_a_id and whatsapp_status = 'failed';
    if counted <> 2 then raise exception 'check 7 failed: % notifications failed, expected 2', counted; end if;
    select count(*) into failure_count from public.notifications where workspace_id = workspace_a_id and kind = 'workflow_failure';
    if failure_count <> 1 then raise exception 'check 7 failed: % workflow_failure notifications, expected 1', failure_count; end if;
    select count(*) into claim_count from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 0 then raise exception 'check 7 failed: a failed alert was claimed again'; end if;
    perform private.worker_mark_notification_failed(claimed.whatsapp_batch_id, 'test failure again');
    select count(*) into failure_count from public.notifications where workspace_id = workspace_a_id and kind = 'workflow_failure';
    if failure_count <> 1 then raise exception 'check 7 failed: marking failed twice wrote a second workflow_failure'; end if;
  else
    raise notice 'Checks 6 and 7 skipped: it is before 10:00 local time, so no digest is allowed yet. Run again after 10:00.';
  end if;

  -- 8. Sent alerts stay sent: the Paid rent in a digest sends nothing.
  update public.notifications set whatsapp_status = 'pending', whatsapp_attempts = 0, whatsapp_batch_id = null where workspace_id = workspace_a_id and kind = 'grace_period_passed';
  update public.rent_dues set status = 'paid' where id in (due_overdue_id, due_not_verified_id);
  if true then
    select count(*) into claim_count from private.worker_claim_overdue_alerts() where session_id = 'history_session_a';
    if claim_count <> 0 then raise exception 'check 8 failed: a digest was claimed for rents that are all Paid'; end if;
    select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'grace_period_passed' and whatsapp_status = 'not_needed';
    if counted <> 2 then raise exception 'check 8 failed: % notifications set to not_needed, expected 2', counted; end if;
  end if;

  raise notice 'Phase 7 checks passed.';
end;
$$;

rollback;
