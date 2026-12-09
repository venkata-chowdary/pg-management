-- Phase 4 intake test. Run after migration 6. Everything is rolled back at the end, so no data is left behind.
-- A failed check stops with an error that names the check.

begin;

do $$
declare
  workspace_a_id uuid;
  workspace_b_id uuid;
  tenant_a_id uuid;
  tenant_b_id uuid;
  inactive_tenant_id uuid;
  due_a_id uuid;
  result record;
  counted bigint;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.workspaces (name, slug) values ('Intake Test A', 'intake-test-a') returning id into workspace_a_id;
  insert into public.workspaces (name, slug) values ('Intake Test B', 'intake-test-b') returning id into workspace_b_id;

  insert into public.platform_senders (provider_session_id) values ('test_session_a'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'test_session_a') where id = workspace_a_id;
  insert into public.platform_senders (provider_session_id) values ('test_session_b'); update public.workspaces set sender_id = (select id from public.platform_senders where provider_session_id = 'test_session_b') where id = workspace_b_id;

  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_a_id, 'Tenant A', '919000000001', today - 40) returning id into tenant_a_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date) values (workspace_b_id, 'Tenant B', '919000000003', today - 40) returning id into tenant_b_id;
  insert into public.tenants (workspace_id, full_name, phone, move_in_date, status, move_out_date) values (workspace_a_id, 'Gone Tenant', '919000000002', today - 90, 'inactive', today - 10) returning id into inactive_tenant_id;

  insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor)
  values (workspace_a_id, tenant_a_id, today, today, today + 30, 100000)
  returning id into due_a_id;

  -- 1. A screenshot from a tenant creates one submission, linked to the open rent due, and asks for one reply.
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-1', 'image', null);
  if result.action <> 'reply' or result.reply_text not like '%We have received your payment screenshot and it is being checked.%' then
    raise exception 'check 1 failed: expected the receipt reply, got %', result.action;
  end if;
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_a_id and rent_due_id = due_a_id and status = 'received';
  if counted <> 1 then raise exception 'check 1 failed: expected 1 linked submission, got %', counted; end if;

  -- 2. The same message again (a webhook retry) changes nothing and sends no second reply.
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-1', 'image', null);
  if result.action <> 'nothing' then raise exception 'check 2 failed: duplicate message got a reply'; end if;
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_a_id;
  if counted <> 1 then raise exception 'check 2 failed: duplicate created a second submission'; end if;

  -- 3. An unknown number creates nothing and gets no reply.
  select * into result from private.worker_receive_message('test_session_a', '919999999999', 'msg-2', 'image', null);
  if result.action <> 'nothing' then raise exception 'check 3 failed: unknown number got a reply'; end if;
  select count(*) into counted from public.payment_submissions where workspace_id in (workspace_a_id, workspace_b_id);
  if counted <> 1 then raise exception 'check 3 failed: unknown number created a submission'; end if;

  -- 4. A tenant of PG B never gets routed through a sender that PG A uses.
  select * into result from private.worker_receive_message('test_session_a', '919000000003', 'msg-3a', 'image', null);
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_b_id;
  if counted <> 0 then raise exception 'check 4 failed: workspace B has a submission from workspace A''s session'; end if;
  select * into result from private.worker_receive_message('test_session_b', '919000000003', 'msg-3', 'image', null);
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_b_id and tenant_id = tenant_b_id;
  if counted <> 1 then raise exception 'check 4 failed: workspace B tenant did not get its own submission'; end if;

  -- 5. A tenant who moved out gets nothing.
  select * into result from private.worker_receive_message('test_session_a', '919000000002', 'msg-4', 'image', null);
  if result.action <> 'nothing' then raise exception 'check 5 failed: inactive tenant got a reply'; end if;

  -- 6. Text gets the help reply once a day. A PDF gets one ask for a screenshot.
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-5', 'text', 'hello');
  if result.action <> 'reply' then raise exception 'check 6 failed: first text got no help reply'; end if;
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-6', 'text', 'hello again');
  if result.action <> 'nothing' then raise exception 'check 6 failed: second text the same day got a second help reply'; end if;
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-7', 'document', null);
  if result.action <> 'reply' then raise exception 'check 6 failed: document got no reply'; end if;
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_a_id;
  if counted <> 1 then raise exception 'check 6 failed: text or document created a submission'; end if;

  -- 7. A screenshot for a rent that is already Paid creates no submission and no reply.
  update public.rent_dues set status = 'paid' where id = due_a_id;
  select * into result from private.worker_receive_message('test_session_a', '919000000001', 'msg-8', 'image', null);
  if result.action <> 'nothing' then raise exception 'check 7 failed: screenshot for a Paid rent got a reply'; end if;
  select count(*) into counted from public.payment_submissions where workspace_id = workspace_a_id;
  if counted <> 1 then raise exception 'check 7 failed: screenshot for a Paid rent created a submission'; end if;

  -- 8. An unknown session is logged as an error and does nothing else.
  select * into result from private.worker_receive_message('no_such_session', '919000000001', 'msg-9', 'image', null);
  if result.action <> 'nothing' then raise exception 'check 8 failed: unknown session got a reply'; end if;
  select count(*) into counted from public.workflow_errors where message like 'Unknown or paused sender session: no_such_session%';
  if counted <> 1 then raise exception 'check 8 failed: unknown session was not logged'; end if;

    -- 9. Only the worker role can run the functions.
  if has_function_privilege('anon', 'private.worker_receive_message(text, text, text, text, text)', 'execute')
    or has_function_privilege('authenticated', 'private.worker_receive_message(text, text, text, text, text)', 'execute') then
    raise exception 'check 9 failed: a login can run the intake function';
  end if;
  if not has_function_privilege('n8n_worker', 'private.worker_receive_message(text, text, text, text, text)', 'execute') then
    raise exception 'check 9 failed: the worker cannot run the intake function';
  end if;

  raise notice 'All Phase 4 intake checks passed.';
end;
$$;

rollback;
