-- Migration 8: owner marks a rent due as Paid, and the tenant gets one confirmation message.
-- Not applied by Claude. Run the whole file once in the Supabase SQL Editor.
--
-- The queued row in message_log is the outbox. Rows written here carry a rent_due_id.
-- Rows written by worker_apply_verification (migration 7) do not, because that workflow
-- sends its own reply straight away. The worker below only picks up rows with a rent_due_id,
-- so an automatic confirmation is never sent twice.

alter table public.message_log drop constraint message_log_delivery_status_check;
alter table public.message_log add constraint message_log_delivery_status_check
  check (delivery_status in ('received', 'queued', 'sending', 'sent', 'delivered', 'failed', 'ignored'));

alter table public.message_log
  add column rent_due_id uuid,
  add column send_attempts smallint not null default 0,
  add column claimed_at timestamptz,
  add column send_error text,
  add foreign key (workspace_id, rent_due_id) references public.rent_dues (workspace_id, id) on delete set null (rent_due_id);

create unique index message_log_one_confirmation_per_rent_due_idx
  on public.message_log (rent_due_id)
  where kind = 'payment_confirmed' and direction = 'out' and rent_due_id is not null;

create index message_log_outbox_idx
  on public.message_log (delivery_status, created_at)
  where direction = 'out' and kind = 'payment_confirmed' and rent_due_id is not null;

create function public.mark_rent_due_paid(target_rent_due_id uuid)
returns table (result_status text, result_already_paid boolean, result_confirmed_at timestamptz, result_confirmed_by uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_due public.rent_dues;
  found_tenant public.tenants;
  latest_submission_id uuid;
  new_confirmation public.payment_confirmations;
  existing_confirmation public.payment_confirmations;
  amount_text text;
begin
  if auth.uid() is null then
    raise exception 'Rent due not found.';
  end if;

  select rent_due.* into found_due
  from public.rent_dues rent_due
  where rent_due.id = target_rent_due_id
    and exists (
      select 1 from public.memberships membership
      where membership.workspace_id = rent_due.workspace_id and membership.user_id = auth.uid() and membership.role = 'owner'
    )
  for update of rent_due;

  if found_due.id is null then
    raise exception 'Rent due not found.';
  end if;

  if found_due.status = 'paid' then
    select * into existing_confirmation from public.payment_confirmations where rent_due_id = found_due.id;
    return query select 'paid', true, existing_confirmation.confirmed_at, existing_confirmation.confirmed_by;
    return;
  end if;

  select * into found_tenant from public.tenants where id = found_due.tenant_id;

  select id into latest_submission_id
  from public.payment_submissions
  where rent_due_id = found_due.id
  order by created_at desc
  limit 1;

  insert into public.payment_confirmations (workspace_id, rent_due_id, submission_id, amount_minor, method, confirmed_by)
  values (found_due.workspace_id, found_due.id, latest_submission_id, found_due.amount_minor, 'owner_manual', auth.uid())
  returning * into new_confirmation;

  update public.rent_dues set status = 'paid' where id = found_due.id;

  if latest_submission_id is not null then
    update public.payment_submissions set status = 'verified' where id = latest_submission_id;
  end if;

  amount_text := trim(to_char(found_due.amount_minor / 100.0, 'FM999G99G99G990'));

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
  values (found_due.workspace_id, auth.uid(), 'owner', 'rent_marked_paid', 'tenant', found_due.tenant_id,
    jsonb_build_object('rent_due_id', found_due.id, 'amount_minor', found_due.amount_minor));

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id, whatsapp_status)
  values (found_due.workspace_id, 'payment_confirmed', found_tenant.full_name || ' paid ₹' || amount_text || ' (marked Paid by you).',
    'confirmed-' || found_due.id, found_tenant.id, found_due.id, latest_submission_id, 'not_needed')
  on conflict (workspace_id, dedupe_key) do nothing;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, delivery_status)
  values (found_due.workspace_id, found_tenant.id, found_due.id, 'out', 'payment_confirmed',
    'Thank you ' || found_tenant.full_name || ', your payment of ₹' || amount_text || ' is confirmed.', 'queued')
  on conflict (rent_due_id) where kind = 'payment_confirmed' and direction = 'out' and rent_due_id is not null do nothing;

  return query select 'paid', false, new_confirmation.confirmed_at, new_confirmation.confirmed_by;
end;
$$;

revoke all on function public.mark_rent_due_paid(uuid) from public, anon;
grant execute on function public.mark_rent_due_paid(uuid) to authenticated;

create function private.worker_claim_confirmation_messages(batch_limit integer default 10)
returns table (message_log_id uuid, session_id text, phone text, message_text text, attempts integer)
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select message.id
    from public.message_log message
    where message.direction = 'out'
      and message.kind = 'payment_confirmed'
      and message.rent_due_id is not null
      and message.send_attempts < 3
      and (
        message.delivery_status = 'queued'
        or (message.delivery_status = 'sending' and message.claimed_at < now() - interval '10 minutes')
      )
      and exists (select 1 from public.tenants tenant where tenant.id = message.tenant_id)
      and exists (
        select 1 from public.integrations integration
        where integration.workspace_id = message.workspace_id and integration.provider = 'wapio' and integration.status <> 'disconnected'
      )
    order by message.created_at
    limit batch_limit
    for update of message skip locked
  ),
  claimed as (
    update public.message_log message
    set delivery_status = 'sending', claimed_at = now(), send_attempts = message.send_attempts + 1
    from picked
    where message.id = picked.id
    returning message.id, message.workspace_id, message.tenant_id, message.body, message.send_attempts
  )
  select claimed.id, session.provider_session_id, tenant.phone, claimed.body, claimed.send_attempts::integer
  from claimed
  join public.tenants tenant on tenant.id = claimed.tenant_id
  cross join lateral (
    select integration.provider_session_id
    from public.integrations integration
    where integration.workspace_id = claimed.workspace_id and integration.provider = 'wapio' and integration.status <> 'disconnected'
    order by integration.created_at
    limit 1
  ) session;
$$;

create function private.worker_mark_message_sent(sent_message_log_id uuid, sent_provider_message_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.message_log
  set delivery_status = 'sent', provider_message_id = nullif(sent_provider_message_id, ''), send_error = null
  where id = sent_message_log_id and kind = 'payment_confirmed' and delivery_status = 'sending';
$$;

create function private.worker_mark_message_failed(failed_message_log_id uuid, error_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  failed_message public.message_log;
  failed_tenant_name text;
begin
  select * into failed_message
  from public.message_log
  where id = failed_message_log_id and kind = 'payment_confirmed' and delivery_status = 'sending'
  for update;

  if failed_message.id is null then
    return;
  end if;

  if failed_message.send_attempts < 3 then
    update public.message_log
    set delivery_status = 'queued', send_error = left(error_message, 500)
    where id = failed_message.id;
    return;
  end if;

  update public.message_log
  set delivery_status = 'failed', send_error = left(error_message, 500)
  where id = failed_message.id;

  select full_name into failed_tenant_name from public.tenants where id = failed_message.tenant_id;

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id)
  values (failed_message.workspace_id, 'workflow_failure',
    'The payment confirmation could not be sent to ' || coalesce(failed_tenant_name, 'the tenant') || '. The rent is still Paid.',
    'confirmation-failed:' || failed_message.id, failed_message.tenant_id, failed_message.rent_due_id)
  on conflict (workspace_id, dedupe_key) do nothing;
end;
$$;

revoke all on function private.worker_claim_confirmation_messages(integer) from public, anon, authenticated;
revoke all on function private.worker_mark_message_sent(uuid, text) from public, anon, authenticated;
revoke all on function private.worker_mark_message_failed(uuid, text) from public, anon, authenticated;
grant execute on function private.worker_claim_confirmation_messages(integer) to n8n_worker;
grant execute on function private.worker_mark_message_sent(uuid, text) to n8n_worker;
grant execute on function private.worker_mark_message_failed(uuid, text) to n8n_worker;
