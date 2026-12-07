do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'n8n_worker') then
    create role n8n_worker nologin noinherit;
  end if;
end;
$$;

grant usage on schema private to n8n_worker;
grant n8n_worker to postgres;

create function private.due_date_in_month(month_start date, due_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select month_start + (least(due_day, (month_start + interval '1 month')::date - month_start) - 1);
$$;

create function private.generate_rent_dues(lookback_days integer default 2, lookahead_days integer default 2)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_count bigint;
begin
  with inserted as (
    insert into public.rent_dues (workspace_id, tenant_id, due_date, period_start, period_end, amount_minor)
    select
      tenant.workspace_id,
      tenant.id,
      term.due_date,
      term.due_date,
      private.due_date_in_month((month.month_start + interval '1 month')::date, term.due_day),
      term.amount_minor
    from public.workspaces workspace
    cross join lateral (select (now() at time zone workspace.timezone)::date as today) local_day
    join public.tenants tenant on tenant.workspace_id = workspace.id and tenant.status = 'active'
    cross join generate_series(0, 2) as month_offset (n)
    cross join lateral (
      select (date_trunc('month', (local_day.today - lookback_days)::timestamp) + month_offset.n * interval '1 month')::date as month_start
    ) month
    cross join lateral (
      select
        rent_terms.amount_minor,
        rent_terms.due_day,
        private.due_date_in_month(month.month_start, rent_terms.due_day) as due_date
      from public.tenant_rent_terms rent_terms
      where rent_terms.tenant_id = tenant.id
        and rent_terms.effective_from <= private.due_date_in_month(month.month_start, rent_terms.due_day)
      order by rent_terms.effective_from desc
      limit 1
    ) term
    where workspace.status = 'active'
      and term.due_date between local_day.today - lookback_days and local_day.today + lookahead_days
      and term.due_date >= tenant.move_in_date
      and (tenant.move_out_date is null or term.due_date < tenant.move_out_date)
    on conflict (tenant_id, period_start) do nothing
    returning workspace_id
  ),
  summary as (
    select workspace_id, count(*) as created from inserted group by workspace_id
  ),
  audited as (
    insert into public.audit_events (workspace_id, actor_kind, action, entity_type, details)
    select workspace_id, 'workflow', 'rent_dues_generated', 'rent_due', jsonb_build_object('count', created)
    from summary
    returning 1
  )
  select coalesce(sum(created), 0) into created_count from summary;

  return jsonb_build_object('created', created_count);
end;
$$;

create function private.claim_due_reminders(batch_limit integer default 20)
returns table (
  reminder_event_id uuid,
  workspace_id uuid,
  workspace_name text,
  payment_instructions text,
  session_id text,
  tenant_name text,
  phone text,
  rent_due_status text,
  kind text,
  day_offset integer,
  due_date text,
  period_start text,
  period_end text,
  amount_minor bigint,
  attempts integer
)
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select
      rent_due.id as rent_due_id,
      rent_due.workspace_id,
      workspace.name as workspace_name,
      workspace.payment_instructions,
      integration.provider_session_id,
      tenant.full_name,
      tenant.phone,
      rent_due.status,
      rent_due.due_date,
      rent_due.period_start,
      rent_due.period_end,
      rent_due.amount_minor,
      (local_time.today - rent_due.due_date) as day_offset
    from public.rent_dues rent_due
    join public.workspaces workspace on workspace.id = rent_due.workspace_id and workspace.status = 'active'
    join public.tenants tenant on tenant.id = rent_due.tenant_id and tenant.workspace_id = rent_due.workspace_id
    join public.subscriptions subscription on subscription.workspace_id = workspace.id
      and subscription.status = 'active' and subscription.expires_at > now()
    cross join lateral (
      select (now() at time zone workspace.timezone)::date as today, (now() at time zone workspace.timezone)::time as now_time
    ) local_time
    cross join lateral (
      select integrations.provider_session_id
      from public.integrations integrations
      where integrations.workspace_id = workspace.id and integrations.provider = 'wapio' and integrations.status <> 'disconnected'
      order by integrations.created_at
      limit 1
    ) integration
    where rent_due.status <> 'paid'
      and tenant.status = 'active'
      and not tenant.reminders_paused
      and rent_due.due_date > tenant.move_in_date
      and (tenant.move_out_date is null or tenant.move_out_date > local_time.today)
      and local_time.now_time >= workspace.send_window_start
      and local_time.now_time < workspace.send_window_end
      and (local_time.today - rent_due.due_date) = any (workspace.reminder_offsets)
  ),
  pending as (
    select
      candidates.*,
      'd' || candidates.day_offset::text as slot_key,
      row_number() over (partition by candidates.workspace_id order by candidates.due_date, candidates.rent_due_id) as workspace_rank
    from candidates
    left join public.reminder_events existing on existing.rent_due_id = candidates.rent_due_id
      and existing.slot_key = 'd' || candidates.day_offset::text
    where existing.id is null
      or (existing.status in ('failed', 'claimed') and existing.attempts < 3 and existing.updated_at < now() - interval '10 minutes')
  ),
  picked as (
    select * from pending order by workspace_rank, workspace_id limit batch_limit
  ),
  claimed as (
    insert into public.reminder_events as event (workspace_id, rent_due_id, slot_key, kind, status, attempts)
    select
      picked.workspace_id,
      picked.rent_due_id,
      picked.slot_key,
      case when picked.day_offset < 0 then 'upcoming' when picked.day_offset = 0 then 'due_today' else 'overdue' end,
      'claimed',
      1
    from picked
    on conflict (rent_due_id, slot_key) do update
      set status = 'claimed', attempts = event.attempts + 1, error = null, updated_at = now()
      where event.status in ('failed', 'claimed') and event.attempts < 3 and event.updated_at < now() - interval '10 minutes'
    returning event.id, event.rent_due_id, event.kind, event.attempts
  )
  select
    claimed.id,
    picked.workspace_id,
    picked.workspace_name,
    picked.payment_instructions,
    picked.provider_session_id,
    picked.full_name,
    picked.phone,
    picked.status,
    claimed.kind,
    picked.day_offset,
    picked.due_date::text,
    picked.period_start::text,
    picked.period_end::text,
    picked.amount_minor,
    claimed.attempts::integer
  from claimed
  join picked on picked.rent_due_id = claimed.rent_due_id
  order by picked.workspace_rank, picked.workspace_id;
$$;

create function private.finish_reminder(
  target_event_id uuid,
  outcome text,
  sent_provider_message_id text,
  failure_reason text,
  sent_body text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.reminder_events;
  gave_up boolean;
begin
  select * into event_row from public.reminder_events where id = target_event_id;
  if event_row.id is null then
    return;
  end if;

  if outcome = 'sent' then
    update public.reminder_events
    set status = 'sent', provider_message_id = nullif(sent_provider_message_id, ''), error = null
    where id = target_event_id;

    insert into public.message_log (workspace_id, tenant_id, direction, kind, body, provider_message_id, delivery_status)
    select rent_due.workspace_id, rent_due.tenant_id, 'out', 'reminder_' || event_row.kind, sent_body,
      nullif(sent_provider_message_id, ''), 'sent'
    from public.rent_dues rent_due
    where rent_due.id = event_row.rent_due_id
    on conflict (workspace_id, direction, provider_message_id) do nothing;
    return;
  end if;

  gave_up = outcome = 'permanent' or (outcome = 'retry' and event_row.attempts >= 3);

  update public.reminder_events
  set status = 'failed',
      error = left(failure_reason, 500),
      attempts = case
        when outcome = 'rate_limited' then greatest(attempts - 1, 0)
        when outcome = 'permanent' then 3
        else attempts
      end
  where id = target_event_id;

  if gave_up then
    insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id)
    select rent_due.workspace_id, 'workflow_failure',
      'Rent reminder could not be delivered to ' || tenant.full_name || '. ' || coalesce(left(failure_reason, 200), ''),
      'reminder-failed:' || target_event_id, rent_due.tenant_id, rent_due.id
    from public.rent_dues rent_due
    join public.tenants tenant on tenant.id = rent_due.tenant_id
    where rent_due.id = event_row.rent_due_id
    on conflict (workspace_id, dedupe_key) do nothing;
  end if;
end;
$$;

create function private.log_workflow_error(
  failed_workflow_name text,
  failed_execution_id text,
  failed_node_name text,
  error_message text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workflow_errors (workflow_name, execution_id, node_name, message)
  values (failed_workflow_name, failed_execution_id, failed_node_name, left(error_message, 2000));
$$;

revoke all on function private.due_date_in_month(date, integer) from public;
revoke all on function private.generate_rent_dues(integer, integer) from public;
revoke all on function private.claim_due_reminders(integer) from public;
revoke all on function private.finish_reminder(uuid, text, text, text, text) from public;
revoke all on function private.log_workflow_error(text, text, text, text) from public;

grant execute on function private.due_date_in_month(date, integer) to n8n_worker;
grant execute on function private.generate_rent_dues(integer, integer) to n8n_worker;
grant execute on function private.claim_due_reminders(integer) to n8n_worker;
grant execute on function private.finish_reminder(uuid, text, text, text, text) to n8n_worker;
grant execute on function private.log_workflow_error(text, text, text, text) to n8n_worker;
