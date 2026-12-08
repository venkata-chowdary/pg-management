-- Migration 9: Rent history, notification read marking, overdue alerts for the owner.
-- Not applied by Claude. Run the whole file once in the Supabase SQL Editor.
--
-- Phase 3 left no mark-read functions, only the direct update policy on notifications, so they are added here.
-- Owner alert: one WhatsApp digest per workspace per batch, sent to workspaces.owner_phone. The per-rent
-- grace_period_passed notifications are the rows being batched; the batch id is the Wapio Idempotency-Key.

-- 1. Rent history read model. Labels come from rent_dues_v, the same place the Tenants list gets them.

create index rent_dues_workspace_due_date_idx on public.rent_dues (workspace_id, due_date, id);
create index payment_submissions_failed_reason_idx on public.payment_submissions (rent_due_id, created_at desc) where status = 'failed';
create index notifications_workspace_unread_idx on public.notifications (workspace_id, created_at desc) where read_at is null;

create view public.rent_history_v with (security_invoker = true) as
select
  dues.id as rent_due_id,
  dues.workspace_id,
  dues.tenant_id,
  tenant.full_name as tenant_name,
  dues.due_date,
  dues.period_start,
  dues.period_end,
  dues.amount_minor,
  dues.display_label,
  dues.overdue_days,
  (confirmation.confirmed_at at time zone workspace.timezone)::date as paid_on,
  case confirmation.method
    when 'screenshot_auto' then 'Screenshot'
    when 'owner_manual' then 'You'
  end as source,
  case
    when dues.display_label = 'not_verified' then (
      select submission.review_reason
      from public.payment_submissions submission
      where submission.rent_due_id = dues.id and submission.status = 'failed'
      order by submission.created_at desc
      limit 1
    )
  end as reason
from public.rent_dues_v dues
join public.tenants tenant on tenant.id = dues.tenant_id
join public.workspaces workspace on workspace.id = dues.workspace_id
left join public.payment_confirmations confirmation on confirmation.rent_due_id = dues.id;

revoke all on public.rent_history_v from public, anon;
grant select on public.rent_history_v to authenticated;

create function public.rent_history(
  target_workspace_id uuid,
  month_start date,
  status_filter text default 'all',
  tenant_filter uuid default null,
  search_text text default null,
  page_limit integer default 30,
  page_offset integer default 0
)
returns table (
  rent_due_id uuid,
  tenant_id uuid,
  tenant_name text,
  due_date date,
  period_start date,
  period_end date,
  amount_minor bigint,
  display_label text,
  overdue_days integer,
  paid_on date,
  source text,
  reason text
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.can_access_workspace(target_workspace_id) then
    raise exception 'You do not have access to this PG.' using errcode = '42501';
  end if;

  return query
  select history.rent_due_id, history.tenant_id, history.tenant_name, history.due_date, history.period_start,
    history.period_end, history.amount_minor, history.display_label, history.overdue_days, history.paid_on,
    history.source, history.reason
  from public.rent_history_v history
  where history.workspace_id = target_workspace_id
    and history.due_date >= month_start
    and history.due_date < (month_start + interval '1 month')::date
    and (status_filter = 'all' or history.display_label = status_filter)
    and (tenant_filter is null or history.tenant_id = tenant_filter)
    and (coalesce(trim(search_text), '') = '' or position(lower(trim(search_text)) in lower(history.tenant_name)) > 0)
  order by history.due_date, history.tenant_name, history.rent_due_id
  limit least(greatest(page_limit, 1), 200)
  offset greatest(page_offset, 0);
end;
$$;

-- Totals ignore the status filter, so the chips and the summary bar always describe the whole month.
create function public.rent_history_totals(
  target_workspace_id uuid,
  month_start date,
  tenant_filter uuid default null,
  search_text text default null
)
returns table (
  collected_minor bigint,
  expected_minor bigint,
  all_count bigint,
  paid_count bigint,
  not_verified_count bigint,
  due_count bigint,
  overdue_count bigint,
  upcoming_count bigint
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.can_access_workspace(target_workspace_id) then
    raise exception 'You do not have access to this PG.' using errcode = '42501';
  end if;

  return query
  select
    coalesce(sum(history.amount_minor) filter (where history.display_label = 'paid'), 0)::bigint,
    coalesce(sum(history.amount_minor), 0)::bigint,
    count(*),
    count(*) filter (where history.display_label = 'paid'),
    count(*) filter (where history.display_label = 'not_verified'),
    count(*) filter (where history.display_label = 'due'),
    count(*) filter (where history.display_label = 'overdue'),
    count(*) filter (where history.display_label = 'upcoming')
  from public.rent_history_v history
  where history.workspace_id = target_workspace_id
    and history.due_date >= month_start
    and history.due_date < (month_start + interval '1 month')::date
    and (tenant_filter is null or history.tenant_id = tenant_filter)
    and (coalesce(trim(search_text), '') = '' or position(lower(trim(search_text)) in lower(history.tenant_name)) > 0);
end;
$$;

revoke all on function public.rent_history(uuid, date, text, uuid, text, integer, integer) from public, anon;
revoke all on function public.rent_history_totals(uuid, date, uuid, text) from public, anon;
grant execute on function public.rent_history(uuid, date, text, uuid, text, integer, integer) to authenticated;
grant execute on function public.rent_history_totals(uuid, date, uuid, text) to authenticated;

-- 2. Mark notifications read, for the signed-in owner, workspace checked.

create function public.mark_notifications_read(notification_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  update public.notifications notification
  set read_at = now()
  where notification.id = any(notification_ids)
    and notification.read_at is null
    and exists (
      select 1 from public.memberships membership
      where membership.workspace_id = notification.workspace_id and membership.user_id = auth.uid()
    );
  get diagnostics changed_count = row_count;
  return changed_count;
end;
$$;

create function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  update public.notifications notification
  set read_at = now()
  where notification.read_at is null
    and exists (
      select 1 from public.memberships membership
      where membership.workspace_id = notification.workspace_id and membership.user_id = auth.uid()
    );
  get diagnostics changed_count = row_count;
  return changed_count;
end;
$$;

revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- 3. Overdue notifications. One per rent due, enforced by the unique dedupe key.

alter table public.notifications drop constraint notifications_whatsapp_status_check;
alter table public.notifications add constraint notifications_whatsapp_status_check
  check (whatsapp_status in ('pending', 'sending', 'sent', 'failed', 'not_needed'));

alter table public.notifications
  add column whatsapp_attempts smallint not null default 0,
  add column whatsapp_claimed_at timestamptz,
  add column whatsapp_batch_id uuid,
  add column whatsapp_error text;

create function private.worker_create_overdue_notifications()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_count bigint;
begin
  with overdue as (
    select
      dues.id as rent_due_id,
      dues.workspace_id,
      tenant.id as tenant_id,
      tenant.full_name,
      workspace.owner_phone
    from public.rent_dues dues
    join public.tenants tenant on tenant.id = dues.tenant_id
    join public.workspaces workspace on workspace.id = dues.workspace_id
    where dues.status <> 'paid'
      and tenant.status = 'active'
      and workspace.status = 'active'
      and (now() at time zone workspace.timezone)::date - dues.due_date - workspace.grace_days > 0
  ),
  created as (
    insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, whatsapp_status)
    select overdue.workspace_id, 'grace_period_passed', overdue.full_name || ' is overdue', 'grace-' || overdue.rent_due_id,
      overdue.tenant_id, overdue.rent_due_id,
      case when overdue.owner_phone is null then 'not_needed' else 'pending' end
    from overdue
    on conflict (workspace_id, dedupe_key) do nothing
    returning related_rent_due_id
  ),
  marked as (
    update public.rent_dues dues
    set grace_alert_sent_at = now()
    from overdue
    where dues.id = overdue.rent_due_id and dues.grace_alert_sent_at is null
    returning dues.id
  )
  select count(*) into created_count from created;

  return created_count;
end;
$$;

-- 4. The WhatsApp digest. At most one message per workspace per batch, inside the sending window. The 10:00 start comes from the workflow schedule.

create function private.worker_claim_overdue_alerts()
returns table (alert_batch_id uuid, session_id text, phone text, message_text text, attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_workspace record;
  batch_id uuid;
  batch_notification_ids uuid[];
  unpaid_count integer;
  unpaid_total_minor bigint;
begin
  for found_workspace in
    select workspace.id as workspace_id, workspace.owner_phone, integration.provider_session_id
    from public.workspaces workspace
    join lateral (
      select candidate.provider_session_id
      from public.integrations candidate
      where candidate.workspace_id = workspace.id and candidate.provider = 'wapio' and candidate.status <> 'disconnected'
      order by candidate.created_at
      limit 1
    ) integration on true
    where workspace.status = 'active'
      and workspace.owner_phone is not null
      and (now() at time zone workspace.timezone)::time >= workspace.send_window_start
      and (now() at time zone workspace.timezone)::time <= workspace.send_window_end
      and exists (
        select 1 from public.notifications waiting
        where waiting.workspace_id = workspace.id
          and waiting.kind = 'grace_period_passed'
          and waiting.whatsapp_attempts < 3
          and (waiting.whatsapp_status = 'pending' or (waiting.whatsapp_status = 'sending' and waiting.whatsapp_claimed_at < now() - interval '10 minutes'))
      )
  loop
    select (array_agg(locked.whatsapp_batch_id) filter (where locked.whatsapp_batch_id is not null))[1]
    into batch_id
    from (
      select waiting.whatsapp_batch_id
      from public.notifications waiting
      where waiting.workspace_id = found_workspace.workspace_id
        and waiting.kind = 'grace_period_passed'
        and waiting.whatsapp_attempts < 3
        and (waiting.whatsapp_status = 'pending' or (waiting.whatsapp_status = 'sending' and waiting.whatsapp_claimed_at < now() - interval '10 minutes'))
      for update skip locked
    ) locked;

    select array_agg(locked.id)
    into batch_notification_ids
    from (
      select waiting.id
      from public.notifications waiting
      where waiting.workspace_id = found_workspace.workspace_id
        and waiting.kind = 'grace_period_passed'
        and waiting.whatsapp_attempts < 3
        and (waiting.whatsapp_status = 'pending' or (waiting.whatsapp_status = 'sending' and waiting.whatsapp_claimed_at < now() - interval '10 minutes'))
        and waiting.whatsapp_batch_id is not distinct from batch_id
      for update skip locked
    ) locked;

    if batch_notification_ids is null then
      continue;
    end if;

    select count(*), coalesce(sum(dues.amount_minor), 0)
    into unpaid_count, unpaid_total_minor
    from public.notifications batched
    join public.rent_dues dues on dues.id = batched.related_rent_due_id
    where batched.id = any(batch_notification_ids) and dues.status <> 'paid';

    if unpaid_count = 0 then
      update public.notifications set whatsapp_status = 'not_needed' where id = any(batch_notification_ids);
      continue;
    end if;

    batch_id := coalesce(batch_id, gen_random_uuid());

    update public.notifications
    set whatsapp_status = 'sending', whatsapp_claimed_at = now(), whatsapp_attempts = whatsapp_attempts + 1, whatsapp_batch_id = batch_id
    where id = any(batch_notification_ids);

    return query select
      batch_id,
      found_workspace.provider_session_id,
      found_workspace.owner_phone,
      'PG Rent: ' || unpaid_count || case when unpaid_count = 1 then ' tenant is' else ' tenants are' end
        || ' overdue (₹' || trim(to_char(unpaid_total_minor / 100.0, 'FM999G99G99G990')) || '). Open the dashboard to see who.',
      (select max(batched.whatsapp_attempts)::integer from public.notifications batched where batched.id = any(batch_notification_ids));
  end loop;
end;
$$;

create function private.worker_mark_notification_sent(sent_batch_id uuid, sent_provider_message_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications
  set whatsapp_status = 'sent', whatsapp_error = null
  where whatsapp_batch_id = sent_batch_id and whatsapp_status = 'sending';
$$;

create function private.worker_mark_notification_failed(failed_batch_id uuid, error_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  failed_workspace_id uuid;
  attempts_used integer;
begin
  select workspace_id, max(whatsapp_attempts)
  into failed_workspace_id, attempts_used
  from public.notifications
  where whatsapp_batch_id = failed_batch_id and whatsapp_status = 'sending'
  group by workspace_id;

  if failed_workspace_id is null then
    return;
  end if;

  if attempts_used < 3 then
    update public.notifications
    set whatsapp_status = 'pending', whatsapp_error = left(error_message, 500)
    where whatsapp_batch_id = failed_batch_id and whatsapp_status = 'sending';
    return;
  end if;

  update public.notifications
  set whatsapp_status = 'failed', whatsapp_error = left(error_message, 500)
  where whatsapp_batch_id = failed_batch_id and whatsapp_status = 'sending';

  insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status)
  values (failed_workspace_id, 'workflow_failure', 'The overdue alert could not be sent on WhatsApp.', 'overdue-alert-failed:' || failed_batch_id, 'not_needed')
  on conflict (workspace_id, dedupe_key) do nothing;
end;
$$;

revoke all on function private.worker_create_overdue_notifications() from public, anon, authenticated;
revoke all on function private.worker_claim_overdue_alerts() from public, anon, authenticated;
revoke all on function private.worker_mark_notification_sent(uuid, text) from public, anon, authenticated;
revoke all on function private.worker_mark_notification_failed(uuid, text) from public, anon, authenticated;
grant execute on function private.worker_create_overdue_notifications() to n8n_worker;
grant execute on function private.worker_claim_overdue_alerts() to n8n_worker;
grant execute on function private.worker_mark_notification_sent(uuid, text) to n8n_worker;
grant execute on function private.worker_mark_notification_failed(uuid, text) to n8n_worker;
