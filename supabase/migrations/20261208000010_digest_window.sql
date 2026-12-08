-- Migration 10: the digest start time (10:00) now comes from the workflow schedule, not from the function.
-- Run once in the Supabase SQL Editor after migration 9.

create or replace function private.worker_claim_overdue_alerts()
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
