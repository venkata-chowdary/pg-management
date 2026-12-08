-- Phase 5: screenshot verification. See docs/status-spec.md for the rules.
-- A rent due becomes Paid automatically only when all three hold:
--   1. the amount read equals the rent due amount
--   2. a payment reference was read
--   3. that reference was not used before in this workspace
-- Everything else is Not verified with a one-line reason. Screenshots are never stored.

create unique index payment_confirmations_reference_idx
  on public.payment_confirmations (workspace_id, source_reference)
  where source_reference is not null;

create function private.worker_apply_verification(
  wapio_session_id text,
  message_id text,
  amount_read_minor bigint,
  reference_read text
)
returns table (action text, session_id text, reply_to text, reply_text text, idempotency_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_workspace_id uuid;
  found_submission public.payment_submissions;
  found_tenant public.tenants;
  found_due public.rent_dues;
  clean_reference text := nullif(upper(regexp_replace(coalesce(reference_read, ''), '\s', '', 'g')), '');
  failure_reason text;
  failed_count integer;
  confirmation_text text;
begin
  select workspace_id into found_workspace_id
  from public.integrations
  where provider = 'wapio' and provider_session_id = wapio_session_id;

  select * into found_submission
  from public.payment_submissions
  where workspace_id = found_workspace_id and provider_message_id = message_id
  for update;

  if found_submission.id is null or found_submission.status <> 'received' then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  select * into found_tenant from public.tenants where id = found_submission.tenant_id;

  if found_submission.rent_due_id is null then
    update public.payment_submissions
    set status = 'failed', extracted_amount_minor = amount_read_minor, extracted_reference = clean_reference,
        review_reason = 'Several rents are open, so this screenshot was not matched'
    where id = found_submission.id;
    insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_submission_id)
    values (found_workspace_id, 'verification_failed', found_tenant.full_name || ' sent a screenshot but several rents are open. Please check.', 'sub-' || found_submission.id, found_tenant.id, found_submission.id)
    on conflict (workspace_id, dedupe_key) do nothing;
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  select * into found_due from public.rent_dues where id = found_submission.rent_due_id for update;

  if found_due.status = 'paid' then
    update public.payment_submissions
    set status = 'failed', review_reason = 'Rent was already Paid'
    where id = found_submission.id;
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  if amount_read_minor is null then
    failure_reason := 'Could not read the amount, rent is ₹' || trim(to_char(found_due.amount_minor / 100.0, 'FM999G99G99G990'));
  elsif amount_read_minor <> found_due.amount_minor then
    failure_reason := 'Read ₹' || trim(to_char(amount_read_minor / 100.0, 'FM999G99G99G990')) || ', rent is ₹' || trim(to_char(found_due.amount_minor / 100.0, 'FM999G99G99G990'));
  elsif clean_reference is null then
    failure_reason := 'No payment reference found on the screenshot';
  elsif exists (
    select 1 from public.payment_confirmations
    where workspace_id = found_workspace_id and source_reference = clean_reference
  ) then
    failure_reason := 'This payment reference was already used';
  end if;

  if failure_reason is null then
    begin
      insert into public.payment_confirmations (workspace_id, rent_due_id, submission_id, amount_minor, method, source_reference)
      values (found_workspace_id, found_due.id, found_submission.id, found_due.amount_minor, 'screenshot_auto', clean_reference);
    exception when unique_violation then
      failure_reason := 'This payment reference was already used';
    end;
  end if;

  if failure_reason is null then
    update public.payment_submissions
    set status = 'verified', extracted_amount_minor = amount_read_minor, extracted_reference = clean_reference, review_reason = null
    where id = found_submission.id;
    update public.rent_dues set status = 'paid' where id = found_due.id;

    insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id)
    values (found_workspace_id, 'payment_confirmed', found_tenant.full_name || ' paid ₹' || trim(to_char(found_due.amount_minor / 100.0, 'FM999G99G99G990')) || ' (confirmed from screenshot).', 'confirmed-' || found_due.id, found_tenant.id, found_due.id, found_submission.id)
    on conflict (workspace_id, dedupe_key) do nothing;

    confirmation_text := 'Thank you ' || found_tenant.full_name || ', your payment of ₹' || trim(to_char(found_due.amount_minor / 100.0, 'FM999G99G99G990')) || ' is confirmed.';
    insert into public.message_log (workspace_id, tenant_id, direction, kind, body, delivery_status)
    values (found_workspace_id, found_tenant.id, 'out', 'payment_confirmed', confirmation_text, 'queued');
    return query select 'reply', wapio_session_id, found_tenant.phone, confirmation_text, 'confirmed-' || message_id;
    return;
  end if;

  select count(*) into failed_count
  from public.payment_submissions
  where rent_due_id = found_due.id and status = 'failed' and id <> found_submission.id;
  failed_count := failed_count + 1;

  update public.payment_submissions
  set status = 'failed', extracted_amount_minor = amount_read_minor, extracted_reference = clean_reference,
      review_reason = failure_reason, resend_count = least(failed_count, 2)
  where id = found_submission.id;
  update public.rent_dues set status = 'not_verified' where id = found_due.id;

  if failed_count <= 2 then
    insert into public.message_log (workspace_id, tenant_id, direction, kind, body, delivery_status)
    values (found_workspace_id, found_tenant.id, 'out', 'resend_request', 'We could not verify your payment. Please send a clearer screenshot.', 'queued');
    return query select 'reply', wapio_session_id, found_tenant.phone, 'We could not verify your payment. Please send a clearer screenshot.', 'resend-' || message_id;
    return;
  end if;

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id)
  values (found_workspace_id, 'verification_failed', found_tenant.full_name || '''s payment could not be verified: ' || failure_reason, 'failed-' || found_due.id || '-final', found_tenant.id, found_due.id, found_submission.id)
  on conflict (workspace_id, dedupe_key) do nothing;
  return query select 'nothing', null::text, null::text, null::text, null::text;
end;
$$;

revoke all on function private.worker_apply_verification(text, text, bigint, text) from public, anon, authenticated;
grant execute on function private.worker_apply_verification(text, text, bigint, text) to n8n_worker;
