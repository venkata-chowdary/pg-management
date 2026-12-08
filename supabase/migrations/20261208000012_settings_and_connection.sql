-- Migration 12: reminder settings, WhatsApp connection health, and the settings overview.
-- Not applied by Claude. Run the whole file once in the Supabase SQL Editor, after migration 11.
--
-- Checked first: workspaces already holds reminder_offsets, send_window_start, send_window_end and grace_days,
-- and the reminder function (migration 3) and the overdue alerts (migrations 9 and 10) read them from the
-- database on every run. So a settings change reaches the workflows with no change in n8n.
--
-- Sending window limit: 6:00 to 22:00. Earlier or later and a reminder would wake a tenant up.

alter table public.integrations add column disconnected_since timestamptz;

create function public.update_reminder_settings(
  new_offsets smallint[],
  new_window_start time,
  new_window_end time,
  new_grace_days smallint
)
returns table (reminder_offsets smallint[], send_window_start time, send_window_end time, grace_days smallint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_workspace public.workspaces;
  sorted_offsets smallint[];
begin
  if auth.uid() is null then
    raise exception 'Sign in again to change settings.' using errcode = '42501';
  end if;

  select workspace.* into found_workspace
  from public.workspaces workspace
  join public.memberships membership on membership.workspace_id = workspace.id
  where membership.user_id = auth.uid() and membership.role = 'owner'
  order by membership.created_at
  limit 1
  for update of workspace;

  if found_workspace.id is null then
    raise exception 'Settings not found.' using errcode = '42501';
  end if;

  if new_offsets is null or coalesce(array_length(new_offsets, 1), 0) not between 1 and 4 then
    raise exception 'Pick between 1 and 4 reminder days.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(new_offsets) as day where day is null or day not between -7 and 14) then
    raise exception 'Each day must be between 7 days before and 14 days after the due date.' using errcode = '22023';
  end if;
  if (select count(distinct day) from unnest(new_offsets) as day) <> array_length(new_offsets, 1) then
    raise exception 'Each day can be used once.' using errcode = '22023';
  end if;
  if new_window_start is null or new_window_end is null then
    raise exception 'Pick a start and an end time.' using errcode = '22023';
  end if;
  if new_window_end <= new_window_start then
    raise exception 'End time must be after start time.' using errcode = '22023';
  end if;
  if new_window_start < time '06:00' or new_window_end > time '22:00' then
    raise exception 'Times must be between 6:00 AM and 10:00 PM.' using errcode = '22023';
  end if;
  if new_grace_days is null or new_grace_days not between 0 and 30 then
    raise exception 'Grace period must be between 0 and 30 days.' using errcode = '22023';
  end if;

  select array_agg(day order by day) into sorted_offsets from unnest(new_offsets) as day;

  if sorted_offsets is distinct from found_workspace.reminder_offsets
    or new_window_start is distinct from found_workspace.send_window_start
    or new_window_end is distinct from found_workspace.send_window_end
    or new_grace_days is distinct from found_workspace.grace_days then

    insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
    values (
      found_workspace.id, auth.uid(), 'owner', 'reminder_settings_changed', 'workspace', found_workspace.id,
      jsonb_build_object(
        'old', jsonb_build_object(
          'reminder_offsets', found_workspace.reminder_offsets,
          'send_window_start', found_workspace.send_window_start,
          'send_window_end', found_workspace.send_window_end,
          'grace_days', found_workspace.grace_days
        ),
        'new', jsonb_build_object(
          'reminder_offsets', sorted_offsets,
          'send_window_start', new_window_start,
          'send_window_end', new_window_end,
          'grace_days', new_grace_days
        )
      )
    );

    update public.workspaces
    set reminder_offsets = sorted_offsets,
        send_window_start = new_window_start,
        send_window_end = new_window_end,
        grace_days = new_grace_days
    where id = found_workspace.id;
  end if;

  return query select sorted_offsets, new_window_start, new_window_end, new_grace_days;
end;
$$;

create function public.settings_overview()
returns table (
  workspace_id uuid,
  workspace_name text,
  owner_email text,
  connection_status text,
  last_health_check_at timestamptz,
  reminder_offsets smallint[],
  send_window_start time,
  send_window_end time,
  grace_days smallint,
  plan_name text,
  active_tenant_limit integer,
  active_tenant_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_workspace public.workspaces;
begin
  if auth.uid() is null then
    raise exception 'Sign in again to see settings.' using errcode = '42501';
  end if;

  select workspace.* into found_workspace
  from public.workspaces workspace
  join public.memberships membership on membership.workspace_id = workspace.id
  where membership.user_id = auth.uid() and membership.role = 'owner'
  order by membership.created_at
  limit 1;

  if found_workspace.id is null then
    raise exception 'Settings not found.' using errcode = '42501';
  end if;

  return query
  select
    found_workspace.id,
    found_workspace.name,
    (select users.email::text from auth.users users where users.id = auth.uid()),
    coalesce(integration.status, 'pending'),
    integration.last_health_check_at,
    found_workspace.reminder_offsets,
    found_workspace.send_window_start,
    found_workspace.send_window_end,
    found_workspace.grace_days,
    plan.name,
    plan.active_tenant_limit,
    (select count(*) from public.tenants tenant where tenant.workspace_id = found_workspace.id and tenant.status = 'active')
  from (select 1) as one
  left join lateral (
    select candidate.status, candidate.last_health_check_at
    from public.integrations candidate
    where candidate.workspace_id = found_workspace.id and candidate.provider = 'wapio'
    order by candidate.created_at
    limit 1
  ) integration on true
  left join lateral (
    select subscription_plan.name, subscription_plan.active_tenant_limit
    from public.subscriptions subscription
    join public.subscription_plans subscription_plan on subscription_plan.id = subscription.plan_id
    where subscription.workspace_id = found_workspace.id
  ) plan on true;
end;
$$;

create function private.worker_list_integrations_to_check()
returns table (session_id text)
language sql
security definer
set search_path = ''
as $$
  select integration.provider_session_id
  from public.integrations integration
  join public.workspaces workspace on workspace.id = integration.workspace_id
  where integration.provider = 'wapio' and workspace.status = 'active'
  order by integration.created_at;
$$;

create function private.worker_record_connection_status(checked_session_id text, checked_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_integration public.integrations;
begin
  if checked_status not in ('connected', 'disconnected') then
    raise exception 'Status must be connected or disconnected.';
  end if;

  select * into found_integration
  from public.integrations
  where provider = 'wapio' and provider_session_id = checked_session_id
  for update;

  if found_integration.id is null then
    return 'unknown_session';
  end if;

  if checked_status = 'disconnected' and found_integration.status <> 'disconnected' then
    update public.integrations
    set status = 'disconnected', last_health_check_at = now(), disconnected_since = clock_timestamp()
    where id = found_integration.id;

    insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status)
    values (
      found_integration.workspace_id,
      'whatsapp_disconnected',
      'WhatsApp is disconnected. Reminders and replies are paused until you reconnect.',
      'whatsapp-disconnected-' || found_integration.id::text || '-' || floor(extract(epoch from clock_timestamp()))::text,
      'not_needed'
    )
    on conflict (workspace_id, dedupe_key) do nothing;

    return 'disconnected';
  end if;

  if checked_status = 'connected' and found_integration.status <> 'connected' then
    update public.integrations
    set status = 'connected', last_health_check_at = now(), disconnected_since = null
    where id = found_integration.id;
    return 'connected';
  end if;

  update public.integrations set last_health_check_at = now() where id = found_integration.id;
  return 'unchanged';
end;
$$;

revoke all on function public.update_reminder_settings(smallint[], time, time, smallint) from public, anon;
revoke all on function public.settings_overview() from public, anon;
revoke all on function private.worker_list_integrations_to_check() from public, anon, authenticated;
revoke all on function private.worker_record_connection_status(text, text) from public, anon, authenticated;

grant execute on function public.update_reminder_settings(smallint[], time, time, smallint) to authenticated;
grant execute on function public.settings_overview() to authenticated;
grant execute on function private.worker_list_integrations_to_check() to n8n_worker;
grant execute on function private.worker_record_connection_status(text, text) to n8n_worker;
