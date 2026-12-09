-- Phase 6 test. Run after migration 8. Everything is rolled back at the end.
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
  tenant_unpaid_id uuid;
  tenant_not_verified_id uuid;
  due_unpaid_id uuid;
  due_not_verified_id uuid;
  test_submission_id uuid;
  control_tenant_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  result record;
  counted bigint;
  stored_status text;
  missing_message text;
  other_message text;
  claimed_ids uuid[];
  first_claim_count bigint;
  second_claim_count bigint;
begin
  select id into owner_a_id from auth.users where lower(email) = lower(owner_a_email);
  if owner_a_id is null then
    raise exception 'No login found for %', owner_a_email;
  end if;

  owner_b_id := gen_random_uuid();
  insert into auth.users (id, aud, role, email) values (owner_b_id, 'authenticated', 'authenticated', 'second-owner-phase6-test@pgrent.test');

  insert into public.workspaces (name, slug) values ('Paid Test PG A', 'paid-test-a') returning id into workspace_a_id;
  insert into public.workspaces (name, slug) values ('Paid Test PG B', 'paid-test-b') returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_a_id, 'owner'), (workspace_b_id, owner_b_id, 'owner');
  insert into public.platform_senders (provider_session_id) values ('paid_session_a'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'paid_session_a') where id = workspace_a_id;
  insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor) values ('paid-test-plan', 'Paid test plan', 5, 0);
  insert into public.subscriptions (workspace_id, plan_id, expires_at)
  select workspace_a_id, id, now() + interval '1 year' from public.subscription_plans where key = 'paid-test-plan';

  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Cash Tenant', '919200000001', today - 40) returning id into tenant_unpaid_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Ananya Singh', '919200000002', today - 40) returning id into tenant_not_verified_id;

  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, tenant_unpaid_id, today, today, today + 30, 900000) returning id into due_unpaid_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status) values (workspace_a_id, tenant_not_verified_id, today, today, today + 30, 900000, 'not_verified') returning id into due_not_verified_id;
  insert into public.payment_submissions (workspace_id, tenant_id, rent_due_id, provider_message_id, status, review_reason)
  values (workspace_a_id, tenant_not_verified_id, due_not_verified_id, 'paid-test-1', 'failed', 'Read ₹7,000, rent is ₹9,000') returning id into test_submission_id;

  -- 1. The anon role cannot call it.
  set local role anon;
  begin
    perform public.mark_rent_due_paid(due_unpaid_id);
    raise exception 'check 1 failed: anon could call mark_rent_due_paid';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- 2. A user of workspace B gets the same answer for workspace A's rent due as for a missing id, and nothing changes.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.mark_rent_due_paid(due_unpaid_id);
  exception when others then
    other_message := sqlerrm;
  end;
  begin
    perform public.mark_rent_due_paid(gen_random_uuid());
  exception when others then
    missing_message := sqlerrm;
  end;
  reset role;
  if other_message is null or other_message is distinct from missing_message then
    raise exception 'check 2 failed: other workspace got "%", missing id got "%"', other_message, missing_message;
  end if;
  select status into stored_status from public.rent_dues where id = due_unpaid_id;
  if stored_status <> 'unpaid' then raise exception 'check 2 failed: workspace B changed the rent due to %', stored_status; end if;

  -- 3. Cash: an unpaid rent due with no screenshot is marked Paid, twice in a row.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into result from public.mark_rent_due_paid(due_unpaid_id);
  if result.result_status <> 'paid' or result.result_already_paid or result.result_confirmed_by <> owner_a_id then
    raise exception 'check 3 failed: first call returned %', result;
  end if;
  select * into result from public.mark_rent_due_paid(due_unpaid_id);
  if result.result_status <> 'paid' or not result.result_already_paid then
    raise exception 'check 3 failed: second call returned %', result;
  end if;
  reset role;

  select status into stored_status from public.rent_dues where id = due_unpaid_id;
  if stored_status <> 'paid' then raise exception 'check 3 failed: rent due is %', stored_status; end if;
  select count(*) into counted from public.payment_confirmations where rent_due_id = due_unpaid_id and method = 'owner_manual' and submission_id is null;
  if counted <> 1 then raise exception 'check 3 failed: expected 1 confirmation, got %', counted; end if;
  select count(*) into counted from public.notifications where related_rent_due_id = due_unpaid_id and kind = 'payment_confirmed';
  if counted <> 1 then raise exception 'check 3 failed: expected 1 notification, got %', counted; end if;
  select count(*) into counted from public.message_log
  where rent_due_id = due_unpaid_id and kind = 'payment_confirmed' and delivery_status = 'queued' and body = 'Thank you Cash Tenant, your payment of ₹9,000 is confirmed.';
  if counted <> 1 then raise exception 'check 3 failed: expected 1 queued message with the right text, got %', counted; end if;
  select count(*) into counted from public.audit_events where workspace_id = workspace_a_id and action = 'rent_marked_paid' and entity_id = tenant_unpaid_id;
  if counted <> 1 then raise exception 'check 3 failed: expected 1 audit event, got %', counted; end if;

  -- 4. Not verified: marked Paid, and the latest screenshot becomes verified.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.mark_rent_due_paid(due_not_verified_id);
  reset role;
  select status into stored_status from public.rent_dues where id = due_not_verified_id;
  if stored_status <> 'paid' then raise exception 'check 4 failed: rent due is %', stored_status; end if;
  select status into stored_status from public.payment_submissions where id = test_submission_id;
  if stored_status <> 'verified' then raise exception 'check 4 failed: submission is %', stored_status; end if;
  select count(*) into counted from public.payment_confirmations where rent_due_id = due_not_verified_id and submission_id = test_submission_id;
  if counted <> 1 then raise exception 'check 4 failed: confirmation does not point at the submission'; end if;

  -- 5. Claiming twice returns each queued message only once, and only these two rows (rows without a rent_due_id are never claimed).
  insert into public.message_log (workspace_id, tenant_id, direction, kind, body, delivery_status)
  values (workspace_a_id, tenant_unpaid_id, 'out', 'payment_confirmed', 'Automatic confirmation that was already sent', 'queued');

  set local role n8n_worker;
  select count(*), array_agg(message_log_id) into first_claim_count, claimed_ids from private.worker_claim_confirmation_messages(10) where session_id = 'paid_session_a';
  select count(*) into second_claim_count from private.worker_claim_confirmation_messages(10) where session_id = 'paid_session_a';
  reset role;
  if first_claim_count <> 2 then raise exception 'check 5 failed: first claim returned % rows', first_claim_count; end if;
  if second_claim_count <> 0 then raise exception 'check 5 failed: second claim returned % rows', second_claim_count; end if;

  -- 6. Sent: marked sent with the provider id.
  set local role n8n_worker;
  perform private.worker_mark_message_sent(claimed_ids[1], 'wapio-msg-1');
  reset role;
  select count(*) into counted from public.message_log where id = claimed_ids[1] and delivery_status = 'sent' and provider_message_id = 'wapio-msg-1';
  if counted <> 1 then raise exception 'check 6 failed: message was not marked sent'; end if;

  -- 7. Failed: retried up to 3 attempts, then the owner gets one failure notification and the rent due stays Paid.
  set local role n8n_worker;
  perform private.worker_mark_message_failed(claimed_ids[2], 'test failure 1');
  reset role;
  select delivery_status into stored_status from public.message_log where id = claimed_ids[2];
  if stored_status <> 'queued' then raise exception 'check 7 failed: after attempt 1 the row is %', stored_status; end if;

  set local role n8n_worker;
  perform * from private.worker_claim_confirmation_messages(10);
  perform private.worker_mark_message_failed(claimed_ids[2], 'test failure 2');
  perform * from private.worker_claim_confirmation_messages(10);
  perform private.worker_mark_message_failed(claimed_ids[2], 'test failure 3');
  select count(*) into counted from private.worker_claim_confirmation_messages(10);
  reset role;
  select delivery_status into stored_status from public.message_log where id = claimed_ids[2];
  if stored_status <> 'failed' then raise exception 'check 7 failed: after attempt 3 the row is %', stored_status; end if;
  if counted <> 0 then raise exception 'check 7 failed: a failed row was claimed again'; end if;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'workflow_failure';
  if counted <> 1 then raise exception 'check 7 failed: expected 1 failure notification, got %', counted; end if;
  select count(*) into counted from public.rent_dues where workspace_id = workspace_a_id and status = 'paid';
  if counted <> 2 then raise exception 'check 7 failed: a rent due left Paid'; end if;

  -- 8. Reminders skip Paid rent dues.
  update public.workspaces set reminder_offsets = '{0}', send_window_start = '00:00', send_window_end = '23:59:59' where id = workspace_a_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Control Tenant', '919200000003', today - 40) returning id into control_tenant_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, control_tenant_id, today, today, today + 30, 900000);
  select count(*) into counted from private.claim_due_reminders(100) where workspace_id = workspace_a_id;
  if counted <> 1 then raise exception 'check 8 failed: expected a reminder for the unpaid control rent due only, got %', counted; end if;

  raise notice 'Phase 6 checks all passed';
end;
$$;

rollback;
