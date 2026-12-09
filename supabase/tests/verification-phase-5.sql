-- Phase 5 verification test. Run after migrations 6 and 7. Everything is rolled back at the end.
-- A failed check stops with an error that names the check.

begin;

do $$
declare
  workspace_a_id uuid;
  workspace_b_id uuid;
  tenant_a1_id uuid;
  tenant_a2_id uuid;
  tenant_b_id uuid;
  due_a1_id uuid;
  due_a2_id uuid;
  due_b_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  result record;
  counted bigint;
  stored_status text;
  stored_reason text;
begin
  insert into public.workspaces (name, slug) values ('Verify Test A', 'verify-test-a') returning id into workspace_a_id;
  insert into public.workspaces (name, slug) values ('Verify Test B', 'verify-test-b') returning id into workspace_b_id;
  insert into public.platform_senders (provider_session_id) values ('verify_session_a'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'verify_session_a') where id = workspace_a_id;
  insert into public.platform_senders (provider_session_id) values ('verify_session_b'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'verify_session_b') where id = workspace_b_id;

  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Tenant One', '919100000001', today - 40) returning id into tenant_a1_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Tenant Two', '919100000002', today - 40) returning id into tenant_a2_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_b_id, 'Tenant Other', '919100000003', today - 40) returning id into tenant_b_id;

  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, tenant_a1_id, today, today, today + 30, 850000) returning id into due_a1_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_a_id, tenant_a2_id, today, today, today + 30, 850000) returning id into due_a2_id;
  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor) values (workspace_b_id, tenant_b_id, today, today, today + 30, 850000) returning id into due_b_id;

  -- 1. Exact amount and a new reference: Paid, one confirmation, one reply.
  perform * from private.worker_receive_message('verify_session_a', '919100000001', 'v-1', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_a', 'v-1', 850000, 'UTR100000001');
  if result.action <> 'reply' or result.reply_text not like '%Thank you Tenant One%' then raise exception 'check 1 failed: no confirmation reply (%)', result.action; end if;
  select status into stored_status from public.rent_dues where id = due_a1_id;
  if stored_status <> 'paid' then raise exception 'check 1 failed: rent due is %', stored_status; end if;
  select count(*) into counted from public.payment_confirmations where rent_due_id = due_a1_id and method = 'screenshot_auto';
  if counted <> 1 then raise exception 'check 1 failed: expected 1 confirmation, got %', counted; end if;

  -- 2. Replaying the same call changes nothing.
  select * into result from private.worker_apply_verification('verify_session_a', 'v-1', 850000, 'UTR100000001');
  if result.action <> 'nothing' then raise exception 'check 2 failed: replay sent a message'; end if;
  select count(*) into counted from public.payment_confirmations where rent_due_id = due_a1_id;
  if counted <> 1 then raise exception 'check 2 failed: replay added a confirmation'; end if;

  -- 3. Wrong amount: Not verified with the reason, one resend request.
  perform * from private.worker_receive_message('verify_session_a', '919100000002', 'v-2', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_a', 'v-2', 700000, 'UTR100000002');
  if result.action <> 'reply' or result.reply_text not like '%We could not verify your payment. Please send a clearer screenshot.%' then raise exception 'check 3 failed: no resend request'; end if;
  select status into stored_status from public.rent_dues where id = due_a2_id;
  if stored_status <> 'not_verified' then raise exception 'check 3 failed: rent due is %', stored_status; end if;
  select review_reason into stored_reason from public.payment_submissions where workspace_id = workspace_a_id and provider_message_id = 'v-2';
  if stored_reason <> 'Read ₹7,000, rent is ₹8,500' then raise exception 'check 3 failed: reason was %', stored_reason; end if;

  -- 4. No reference read: Not verified (second resend request).
  perform * from private.worker_receive_message('verify_session_a', '919100000002', 'v-3', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_a', 'v-3', 850000, null);
  if result.action <> 'reply' then raise exception 'check 4 failed: no second resend request'; end if;
  select review_reason into stored_reason from public.payment_submissions where workspace_id = workspace_a_id and provider_message_id = 'v-3';
  if stored_reason <> 'No payment reference found on the screenshot' then raise exception 'check 4 failed: reason was %', stored_reason; end if;

  -- 5. A reference already used by another tenant in the same workspace: Not verified. After the third failure the owner is notified and the tenant gets nothing.
  perform * from private.worker_receive_message('verify_session_a', '919100000002', 'v-4', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_a', 'v-4', 850000, 'utr 100000001');
  if result.action <> 'nothing' then raise exception 'check 5 failed: a third failure still messaged the tenant'; end if;
  select review_reason into stored_reason from public.payment_submissions where workspace_id = workspace_a_id and provider_message_id = 'v-4';
  if stored_reason <> 'This payment reference was already used' then raise exception 'check 5 failed: reason was %', stored_reason; end if;
  select count(*) into counted from public.notifications where workspace_id = workspace_a_id and kind = 'verification_failed' and related_rent_due_id = due_a2_id;
  if counted <> 1 then raise exception 'check 5 failed: expected 1 owner notification, got %', counted; end if;

  -- 6. The same reference in another workspace is allowed.
  perform * from private.worker_receive_message('verify_session_b', '919100000003', 'v-5', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_b', 'v-5', 850000, 'UTR100000001');
  select status into stored_status from public.rent_dues where id = due_b_id;
  if stored_status <> 'paid' then raise exception 'check 6 failed: the same reference in another workspace was refused'; end if;

  -- 7. A verification call from workspace B's session cannot touch workspace A's submissions.
  perform * from private.worker_receive_message('verify_session_a', '919100000002', 'v-6', 'image', null);
  select * into result from private.worker_apply_verification('verify_session_b', 'v-6', 850000, 'UTR100000099');
  if result.action <> 'nothing' then raise exception 'check 7 failed: another workspace verified this submission'; end if;
  select status into stored_status from public.payment_submissions where workspace_id = workspace_a_id and provider_message_id = 'v-6';
  if stored_status <> 'received' then raise exception 'check 7 failed: submission changed to %', stored_status; end if;

  -- 8. Only the worker role can run the function.
  if has_function_privilege('anon', 'private.worker_apply_verification(text, text, bigint, text)', 'execute')
    or has_function_privilege('authenticated', 'private.worker_apply_verification(text, text, bigint, text)', 'execute') then
    raise exception 'check 8 failed: a login can run the verification function';
  end if;
  if not has_function_privilege('n8n_worker', 'private.worker_apply_verification(text, text, bigint, text)', 'execute') then
    raise exception 'check 8 failed: the worker cannot run the verification function';
  end if;

  raise notice 'All Phase 5 verification checks passed.';
end;
$$;

rollback;
