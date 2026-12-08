-- Phase 4: WhatsApp intake. One worker function does the whole job for one incoming message.
-- Screenshot files are never stored. A submission row only records that a screenshot arrived.

create function private.worker_receive_message(
  wapio_session_id text,
  sender_phone text,
  message_id text,
  message_kind text,
  message_text text
)
returns table (action text, session_id text, reply_to text, reply_text text, idempotency_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_workspace_id uuid;
  found_tenant public.tenants;
  clean_phone text := regexp_replace(coalesce(sender_phone, ''), '\D', '', 'g');
  inserted_log_id uuid;
  open_due_count integer;
  open_due_id uuid;
  paid_due_exists boolean;
  workspace_today date := (now() at time zone 'Asia/Kolkata')::date;
  reply_kind text;
  reply_body text;
begin
  select workspace_id into found_workspace_id
  from public.integrations
  where provider = 'wapio' and provider_session_id = wapio_session_id and status = 'connected';

  if found_workspace_id is null then
    insert into public.workflow_errors (workflow_name, node_name, message)
    values ('PG Management - Intake - Incoming WhatsApp', 'worker_receive_message', left('Unknown or disconnected Wapio session: ' || coalesce(wapio_session_id, ''), 2000));
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  if length(clean_phone) = 10 then
    clean_phone := '91' || clean_phone;
  end if;

  select * into found_tenant
  from public.tenants
  where workspace_id = found_workspace_id and phone = clean_phone and status = 'active';

  insert into public.message_log (workspace_id, tenant_id, direction, kind, body, provider_message_id, delivery_status)
  values (
    found_workspace_id,
    found_tenant.id,
    'in',
    coalesce(nullif(message_kind, ''), 'unknown'),
    left(message_text, 1000),
    message_id,
    case when found_tenant.id is null then 'ignored' else 'received' end
  )
  on conflict (workspace_id, direction, provider_message_id) do nothing
  returning id into inserted_log_id;

  if inserted_log_id is null or found_tenant.id is null then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  if message_kind = 'image' then
    select count(*) into open_due_count
    from public.rent_dues
    where workspace_id = found_workspace_id and tenant_id = found_tenant.id and status in ('unpaid', 'not_verified');

    select exists (
      select 1 from public.rent_dues
      where workspace_id = found_workspace_id and tenant_id = found_tenant.id and status = 'paid' and due_date >= workspace_today - 45
    ) into paid_due_exists;

    if open_due_count = 0 and paid_due_exists then
      update public.message_log set delivery_status = 'ignored', body = 'Screenshot for a rent that is already Paid'
      where id = inserted_log_id;
      return query select 'nothing', null::text, null::text, null::text, null::text;
      return;
    end if;

    if open_due_count = 1 then
      select id into open_due_id
      from public.rent_dues
      where workspace_id = found_workspace_id and tenant_id = found_tenant.id and status in ('unpaid', 'not_verified');
    end if;

    insert into public.payment_submissions (workspace_id, tenant_id, rent_due_id, provider_message_id)
    values (found_workspace_id, found_tenant.id, open_due_id, message_id);

    reply_kind := 'screenshot_received';
    reply_body := 'We have received your payment screenshot and it is being checked.';
  elsif message_kind = 'text' then
    reply_kind := 'help';
    reply_body := 'Hi ' || found_tenant.full_name || ', to pay your rent, please send a screenshot of your payment here.';
  else
    reply_kind := 'ask_screenshot';
    reply_body := 'Please send your payment screenshot as a photo or image.';
  end if;

  if reply_kind in ('help', 'ask_screenshot') and exists (
    select 1 from public.message_log
    where workspace_id = found_workspace_id and tenant_id = found_tenant.id and direction = 'out' and kind = reply_kind
      and (created_at at time zone 'Asia/Kolkata')::date = workspace_today
  ) then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  insert into public.message_log (workspace_id, tenant_id, direction, kind, body, delivery_status)
  values (found_workspace_id, found_tenant.id, 'out', reply_kind, reply_body, 'queued');

  return query select 'reply', wapio_session_id, found_tenant.phone, reply_body, 'reply-' || message_id;
end;
$$;

create function private.worker_log_intake_error(failed_node_name text, error_message text, failed_session_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workflow_errors (workspace_id, workflow_name, node_name, message)
  values (
    (select workspace_id from public.integrations where provider = 'wapio' and provider_session_id = failed_session_id),
    'PG Management - Intake - Incoming WhatsApp',
    failed_node_name,
    left(error_message, 2000)
  );
$$;

revoke all on function private.worker_receive_message(text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.worker_log_intake_error(text, text, text) from public, anon, authenticated;
grant execute on function private.worker_receive_message(text, text, text, text, text) to n8n_worker;
grant execute on function private.worker_log_intake_error(text, text, text) to n8n_worker;
