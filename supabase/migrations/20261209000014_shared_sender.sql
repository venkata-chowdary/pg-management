-- Migration 14: one shared Vency WhatsApp sender for all PGs.
-- See WHATSAPP_ARCHITECTURE_CHANGE_PLAN.md. Phases 1 to 4: sender table, branding columns, global phone rule,
-- message rendering, phone based routing, sender based outbound, pause switch and health check.
-- The old public.integrations table is left in place here and dropped by migration 15.

-- Phase 1: sender table and branding columns

create table public.platform_senders (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'wapio' check (provider in ('wapio')),
  provider_session_id text not null,
  phone text check (phone ~ '^[0-9]{10,15}$'),
  status text not null default 'active' check (status in ('active', 'paused', 'disconnected')),
  last_health_check_at timestamptz,
  disconnected_since timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_session_id)
);
alter table public.platform_senders enable row level security;
revoke all on public.platform_senders from anon, authenticated;
create trigger platform_senders_set_updated_at before update on public.platform_senders for each row execute function private.set_updated_at();

alter table public.workspaces
  add column sender_id uuid references public.platform_senders (id) on delete restrict,
  add column display_name text,
  add column signature text;
create index workspaces_sender_id_idx on public.workspaces (sender_id);

-- The first connected Wapio session (or any session) becomes the shared Vency sender. Every PG points to it.
insert into public.platform_senders (provider_session_id, status, last_health_check_at)
select integration.provider_session_id, 'active', integration.last_health_check_at
from public.integrations integration
order by (integration.status = 'connected') desc, integration.created_at
limit 1;

update public.workspaces set sender_id = (select id from public.platform_senders order by created_at limit 1);

alter table public.message_log add column sender_id uuid references public.platform_senders (id) on delete set null;
create index message_log_provider_message_id_idx on public.message_log (provider_message_id) where provider_message_id is not null;
create index payment_submissions_provider_message_id_idx on public.payment_submissions (provider_message_id);

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('verification_failed', 'grace_period_passed', 'payment_confirmed', 'whatsapp_disconnected', 'workflow_failure', 'messaging_paused'));

-- One number can belong to one active tenant in the whole platform.
do $$
begin
  if exists (select 1 from public.tenants where status = 'active' group by phone having count(*) > 1) then
    raise exception 'Active tenants share a phone number across PGs. Fix them before running this migration.';
  end if;
end;
$$;
drop index public.tenants_active_phone_idx;
create unique index tenants_active_phone_global_idx on public.tenants (phone) where status = 'active';

create or replace function public.create_tenant(
  target_workspace_id uuid,
  tenant_full_name text,
  tenant_phone text,
  tenant_monthly_rent_minor bigint,
  tenant_move_in_date date,
  tenant_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(tenant_full_name, ''));
  clean_note text := nullif(btrim(coalesce(tenant_note, '')), '');
  clean_phone text;
  plan_limit integer;
  active_count integer;
  new_tenant_id uuid;
begin
  if not private.can_access_workspace(target_workspace_id) then
    raise exception 'You do not have access to this PG.' using errcode = '42501';
  end if;
  if clean_name = '' then
    raise exception 'Enter the full name.' using hint = 'full_name';
  end if;
  clean_phone := private.normalize_phone(tenant_phone);
  if tenant_monthly_rent_minor is null or tenant_monthly_rent_minor <= 0 then
    raise exception 'Enter a rent above zero.' using hint = 'monthly_rent';
  end if;
  if tenant_move_in_date is null then
    raise exception 'Pick the move-in date.' using hint = 'move_in_date';
  end if;

  perform 1 from public.workspaces where id = target_workspace_id for update;

  select plan.active_tenant_limit into plan_limit
  from public.subscriptions subscription
  join public.subscription_plans plan on plan.id = subscription.plan_id
  where subscription.workspace_id = target_workspace_id;
  if plan_limit is null then
    raise exception 'This PG has no plan yet.' using hint = 'limit';
  end if;

  select count(*) into active_count
  from public.tenants
  where workspace_id = target_workspace_id and status = 'active';
  if active_count >= plan_limit then
    raise exception 'Your plan allows % active tenants. Mark a moved-out tenant inactive to add more.', plan_limit
      using hint = 'limit';
  end if;

  if exists (
    select 1 from public.tenants
    where workspace_id = target_workspace_id and phone = clean_phone and status = 'active'
  ) then
    raise exception 'An active tenant already uses this number.' using hint = 'phone';
  end if;
  if exists (
    select 1 from public.tenants
    where phone = clean_phone and status = 'active'
  ) then
    raise exception 'This number is already linked to another PG.' using hint = 'phone';
  end if;

  insert into public.tenants (workspace_id, full_name, phone, move_in_date, note)
  values (target_workspace_id, clean_name, clean_phone, tenant_move_in_date, clean_note)
  returning id into new_tenant_id;

  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
  values (target_workspace_id, new_tenant_id, tenant_monthly_rent_minor, extract(day from tenant_move_in_date)::smallint, tenant_move_in_date);

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
  values (target_workspace_id, auth.uid(), 'owner', 'tenant_created', 'tenant', new_tenant_id,
    jsonb_build_object('full_name', clean_name, 'monthly_rent_minor', tenant_monthly_rent_minor, 'move_in_date', tenant_move_in_date));

  return new_tenant_id;
end;
$$;

create or replace function public.update_tenant(
  target_tenant_id uuid,
  tenant_full_name text,
  tenant_phone text,
  tenant_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_tenant public.tenants := private.owned_tenant(target_tenant_id);
  clean_name text := btrim(coalesce(tenant_full_name, ''));
  clean_note text := nullif(btrim(coalesce(tenant_note, '')), '');
  clean_phone text;
  changed_fields text[] := '{}';
begin
  if clean_name = '' then
    raise exception 'Enter the full name.' using hint = 'full_name';
  end if;
  clean_phone := private.normalize_phone(tenant_phone);

  if existing_tenant.status = 'active' and exists (
    select 1 from public.tenants
    where workspace_id = existing_tenant.workspace_id and phone = clean_phone and status = 'active' and id <> existing_tenant.id
  ) then
    raise exception 'An active tenant already uses this number.' using hint = 'phone';
  end if;
  if existing_tenant.status = 'active' and exists (
    select 1 from public.tenants
    where phone = clean_phone and status = 'active' and id <> existing_tenant.id
  ) then
    raise exception 'This number is already linked to another PG.' using hint = 'phone';
  end if;

  if clean_name <> existing_tenant.full_name then
    changed_fields := changed_fields || 'full_name';
  end if;
  if clean_phone <> existing_tenant.phone then
    changed_fields := changed_fields || 'phone';
  end if;
  if clean_note is distinct from existing_tenant.note then
    changed_fields := changed_fields || 'note';
  end if;
  if cardinality(changed_fields) = 0 then
    return;
  end if;

  update public.tenants
  set full_name = clean_name, phone = clean_phone, note = clean_note
  where id = existing_tenant.id;

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
  values (existing_tenant.workspace_id, auth.uid(), 'owner', 'tenant_updated', 'tenant', existing_tenant.id,
    jsonb_build_object('changed', changed_fields));
end;
$$;

-- Phase 2: every tenant and owner message is built here. n8n only sends what the database returns.
-- Layout: PG display name on the first line, the body, then the PG signature. Vency controls all wording.

create function private.render_message(message_kind text, target_workspace_id uuid, vars jsonb)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_workspace public.workspaces;
  shown_name text;
  shown_signature text;
  tenant_name text := coalesce(vars->>'tenant_name', 'there');
  amount_text text;
  due_text text;
  period_text text;
  day_offset integer := coalesce((vars->>'day_offset')::integer, 0);
  body text;
begin
  select * into found_workspace from public.workspaces where id = target_workspace_id;
  if found_workspace.id is null then
    raise exception 'Workspace not found.';
  end if;

  shown_name := coalesce(nullif(btrim(found_workspace.display_name), ''), found_workspace.name);
  shown_signature := coalesce(nullif(btrim(found_workspace.signature), ''), '— ' || shown_name);

  if vars ? 'amount_minor' then
    amount_text := '₹' || trim(to_char((vars->>'amount_minor')::bigint / 100.0, 'FM999G99G99G990'));
  end if;
  if vars ? 'due_date' then
    due_text := to_char((vars->>'due_date')::date, 'FMDD Mon YYYY');
  end if;
  if vars ? 'period_start' and vars ? 'period_end' then
    period_text := to_char((vars->>'period_start')::date, 'FMDD Mon YYYY') || ' to ' || to_char((vars->>'period_end')::date - 1, 'FMDD Mon YYYY');
  end if;

  if message_kind = 'reminder' then
    if day_offset = -1 then
      body := 'Hi ' || tenant_name || ', a gentle reminder: your rent of ' || amount_text || ' is due tomorrow (' || due_text || ') for ' || period_text || '.';
    elsif day_offset < -1 then
      body := 'Hi ' || tenant_name || ', a gentle reminder: your rent of ' || amount_text || ' is due in ' || (-day_offset) || ' days (' || due_text || ') for ' || period_text || '.';
    elsif day_offset = 0 then
      body := 'Hi ' || tenant_name || ', your rent of ' || amount_text || ' is due today (' || due_text || ') for ' || period_text || '.';
    else
      body := 'Hi ' || tenant_name || ', your rent of ' || amount_text || ' was due on ' || due_text || ' (' || day_offset || ' days ago). Please pay at the earliest.';
    end if;
    if nullif(btrim(coalesce(found_workspace.payment_instructions, '')), '') is not null then
      body := body || E'\n\n' || found_workspace.payment_instructions;
    else
      body := body || E'\n\nOnce paid, please send a screenshot of the payment here.';
    end if;
  elsif message_kind = 'screenshot_received' then
    body := 'We have received your payment screenshot and it is being checked.';
  elsif message_kind = 'help' then
    body := 'Hi ' || tenant_name || ', to pay your rent, please send a screenshot of your payment here.';
  elsif message_kind = 'ask_screenshot' then
    body := 'Please send your payment screenshot as a photo or image.';
  elsif message_kind = 'payment_confirmed' then
    body := 'Thank you ' || tenant_name || ', your payment of ' || amount_text || ' is confirmed.';
  elsif message_kind = 'resend_request' then
    body := 'We could not verify your payment. Please send a clearer screenshot.';
  elsif message_kind = 'unreadable' then
    body := 'We could not read your screenshot. Please send it again.';
  elsif message_kind = 'owner_digest' then
    return '*' || shown_name || E'*\n\n' || 'Rent update: ' || (vars->>'unpaid_count') || case when (vars->>'unpaid_count')::integer = 1 then ' tenant is' else ' tenants are' end
      || ' overdue (₹' || trim(to_char((vars->>'unpaid_total_minor')::bigint / 100.0, 'FM999G99G99G990')) || '). Open the dashboard to see who.';
  else
    raise exception 'Unknown message kind: %', message_kind;
  end if;

  return '*' || shown_name || E'*\n\n' || body || E'\n\n' || shown_signature;
end;
$$;

revoke all on function private.render_message(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function private.render_message(text, uuid, jsonb) to n8n_worker;

-- The owner's read-only preview of their own messages (dashboard "Message texts").
create function public.message_previews()
returns table (label text, preview text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_workspace_id uuid;
  sample jsonb := jsonb_build_object(
    'tenant_name', 'Ravi', 'amount_minor', 800000, 'due_date', current_date + 1,
    'period_start', current_date + 1, 'period_end', (current_date + 1) + 31
  );
begin
  if auth.uid() is null then
    raise exception 'Sign in again to see messages.' using errcode = '42501';
  end if;

  select membership.workspace_id into found_workspace_id
  from public.memberships membership
  where membership.user_id = auth.uid() and membership.role = 'owner'
  order by membership.created_at
  limit 1;
  if found_workspace_id is null then
    raise exception 'Messages not found.' using errcode = '42501';
  end if;

  return query select 'Reminder before the due date'::text, private.render_message('reminder', found_workspace_id, sample || '{"day_offset": -1}');
  return query select 'Reminder on the due date'::text, private.render_message('reminder', found_workspace_id, sample || '{"day_offset": 0}');
  return query select 'Reminder after the due date'::text, private.render_message('reminder', found_workspace_id, sample || '{"day_offset": 2}');
  return query select 'Payment confirmed'::text, private.render_message('payment_confirmed', found_workspace_id, sample);
  return query select 'Screenshot received'::text, private.render_message('screenshot_received', found_workspace_id, sample);
  return query select 'Could not verify the screenshot'::text, private.render_message('resend_request', found_workspace_id, sample);
end;
$$;

revoke all on function public.message_previews() from public, anon;
grant execute on function public.message_previews() to authenticated;

-- Phase 3: routing and outbound through the sender

drop function private.worker_receive_message(text, text, text, text, text);
create function private.worker_receive_message(
  sender_session_id text,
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
  found_sender public.platform_senders;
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
  select * into found_sender
  from public.platform_senders
  where provider = 'wapio' and provider_session_id = sender_session_id;

  if found_sender.id is null or found_sender.status <> 'active' then
    insert into public.workflow_errors (workflow_name, node_name, message)
    values ('PG Management - Intake - Incoming WhatsApp', 'worker_receive_message', left('Unknown or paused sender session: ' || coalesce(sender_session_id, ''), 2000));
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  if length(clean_phone) = 10 then
    clean_phone := '91' || clean_phone;
  end if;

  -- One active PG per phone number. If an old duplicate ever exists, the PG we messaged last wins.
  select tenant.* into found_tenant
  from public.tenants tenant
  join public.workspaces workspace on workspace.id = tenant.workspace_id
  where tenant.phone = clean_phone
    and tenant.status = 'active'
    and workspace.status = 'active'
    and workspace.sender_id = found_sender.id
  order by
    (select max(sent.created_at) from public.message_log sent where sent.tenant_id = tenant.id and sent.direction = 'out') desc nulls last,
    tenant.created_at desc
  limit 1;

  if found_tenant.id is null then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  found_workspace_id := found_tenant.workspace_id;

  insert into public.message_log (workspace_id, tenant_id, sender_id, direction, kind, body, provider_message_id, delivery_status)
  values (
    found_workspace_id,
    found_tenant.id,
    found_sender.id,
    'in',
    coalesce(nullif(message_kind, ''), 'unknown'),
    left(message_text, 1000),
    message_id,
    'received'
  )
  on conflict (workspace_id, direction, provider_message_id) do nothing
  returning id into inserted_log_id;

  if inserted_log_id is null then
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
  elsif message_kind = 'text' then
    reply_kind := 'help';
  else
    reply_kind := 'ask_screenshot';
  end if;

  if reply_kind in ('help', 'ask_screenshot') and exists (
    select 1 from public.message_log
    where workspace_id = found_workspace_id and tenant_id = found_tenant.id and direction = 'out' and kind = reply_kind
      and (created_at at time zone 'Asia/Kolkata')::date = workspace_today
  ) then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  reply_body := private.render_message(reply_kind, found_workspace_id, jsonb_build_object('tenant_name', found_tenant.full_name));

  insert into public.message_log (workspace_id, tenant_id, sender_id, direction, kind, body, delivery_status)
  values (found_workspace_id, found_tenant.id, found_sender.id, 'out', reply_kind, reply_body, 'queued');

  return query select 'reply', found_sender.provider_session_id, found_tenant.phone, reply_body, 'reply-' || message_id;
end;
$$;

create or replace function private.worker_log_intake_error(failed_node_name text, error_message text, failed_session_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workflow_errors (workspace_id, workflow_name, node_name, message)
  values (
    null,
    'PG Management - Intake - Incoming WhatsApp',
    failed_node_name,
    left(error_message, 2000)
  );
$$;

drop function private.worker_apply_verification(text, text, bigint, text);
create function private.worker_apply_verification(
  sender_session_id text,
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
  found_sender public.platform_senders;
  found_workspace_id uuid;
  found_submission public.payment_submissions;
  found_tenant public.tenants;
  found_due public.rent_dues;
  clean_reference text := nullif(upper(regexp_replace(coalesce(reference_read, ''), '\s', '', 'g')), '');
  failure_reason text;
  failed_count integer;
  confirmation_text text;
  resend_text text;
begin
  select * into found_sender
  from public.platform_senders
  where provider = 'wapio' and provider_session_id = sender_session_id;

  if found_sender.id is null then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  select submission.* into found_submission
  from public.payment_submissions submission
  join public.workspaces workspace on workspace.id = submission.workspace_id
  where submission.provider_message_id = message_id and workspace.sender_id = found_sender.id
  for update of submission;

  if found_submission.id is null or found_submission.status <> 'received' then
    return query select 'nothing', null::text, null::text, null::text, null::text;
    return;
  end if;

  found_workspace_id := found_submission.workspace_id;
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

    confirmation_text := private.render_message('payment_confirmed', found_workspace_id,
      jsonb_build_object('tenant_name', found_tenant.full_name, 'amount_minor', found_due.amount_minor));
    insert into public.message_log (workspace_id, tenant_id, sender_id, direction, kind, body, delivery_status)
    values (found_workspace_id, found_tenant.id, found_sender.id, 'out', 'payment_confirmed', confirmation_text, 'queued');
    return query select 'reply', found_sender.provider_session_id, found_tenant.phone, confirmation_text, 'confirmed-' || message_id;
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
    resend_text := private.render_message('resend_request', found_workspace_id, jsonb_build_object('tenant_name', found_tenant.full_name));
    insert into public.message_log (workspace_id, tenant_id, sender_id, direction, kind, body, delivery_status)
    values (found_workspace_id, found_tenant.id, found_sender.id, 'out', 'resend_request', resend_text, 'queued');
    return query select 'reply', found_sender.provider_session_id, found_tenant.phone, resend_text, 'resend-' || message_id;
    return;
  end if;

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id)
  values (found_workspace_id, 'verification_failed', found_tenant.full_name || '''s payment could not be verified: ' || failure_reason, 'failed-' || found_due.id || '-final', found_tenant.id, found_due.id, found_submission.id)
  on conflict (workspace_id, dedupe_key) do nothing;
  return query select 'nothing', null::text, null::text, null::text, null::text;
end;
$$;

-- The "could not read your screenshot" reply is also built here so n8n holds no wording.
create function private.worker_render_unreadable_reply(sender_session_id text, tenant_phone text, message_id text)
returns table (session_id text, reply_to text, reply_text text, idempotency_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_sender public.platform_senders;
  found_tenant public.tenants;
  clean_phone text := regexp_replace(coalesce(tenant_phone, ''), '\D', '', 'g');
begin
  select * into found_sender from public.platform_senders
  where provider = 'wapio' and provider_session_id = sender_session_id and status = 'active';
  if found_sender.id is null then
    return;
  end if;
  if length(clean_phone) = 10 then
    clean_phone := '91' || clean_phone;
  end if;

  select tenant.* into found_tenant
  from public.tenants tenant
  join public.workspaces workspace on workspace.id = tenant.workspace_id
  where tenant.phone = clean_phone and tenant.status = 'active' and workspace.status = 'active' and workspace.sender_id = found_sender.id
  order by
    (select max(sent.created_at) from public.message_log sent where sent.tenant_id = tenant.id and sent.direction = 'out') desc nulls last,
    tenant.created_at desc
  limit 1;
  if found_tenant.id is null then
    return;
  end if;

  return query select found_sender.provider_session_id, found_tenant.phone,
    private.render_message('unreadable', found_tenant.workspace_id, jsonb_build_object('tenant_name', found_tenant.full_name)),
    'unreadable-' || message_id;
end;
$$;

drop function private.claim_due_reminders(integer);
create function private.claim_due_reminders(batch_limit integer default 20)
returns table (
  reminder_event_id uuid,
  workspace_id uuid,
  session_id text,
  tenant_name text,
  phone text,
  message_text text,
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
      sender.provider_session_id,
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
    join public.platform_senders sender on sender.id = workspace.sender_id and sender.status = 'active'
    join public.tenants tenant on tenant.id = rent_due.tenant_id and tenant.workspace_id = rent_due.workspace_id
    join public.subscriptions subscription on subscription.workspace_id = workspace.id
      and subscription.status = 'active' and subscription.expires_at > now()
    cross join lateral (
      select (now() at time zone workspace.timezone)::date as today, (now() at time zone workspace.timezone)::time as now_time
    ) local_time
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
    picked.provider_session_id,
    picked.full_name,
    picked.phone,
    private.render_message('reminder', picked.workspace_id, jsonb_build_object(
      'tenant_name', picked.full_name,
      'amount_minor', picked.amount_minor,
      'due_date', picked.due_date,
      'period_start', picked.period_start,
      'period_end', picked.period_end,
      'day_offset', picked.day_offset
    )),
    claimed.attempts::integer
  from claimed
  join picked on picked.rent_due_id = claimed.rent_due_id
  order by picked.workspace_rank, picked.workspace_id;
$$;

create or replace function private.finish_reminder(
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

    insert into public.message_log (workspace_id, tenant_id, sender_id, direction, kind, body, provider_message_id, delivery_status)
    select rent_due.workspace_id, rent_due.tenant_id, workspace.sender_id, 'out', 'reminder_' || event_row.kind, sent_body,
      nullif(sent_provider_message_id, ''), 'sent'
    from public.rent_dues rent_due
    join public.workspaces workspace on workspace.id = rent_due.workspace_id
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

create or replace function private.worker_claim_confirmation_messages(batch_limit integer default 10)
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
        select 1
        from public.workspaces workspace
        join public.platform_senders sender on sender.id = workspace.sender_id and sender.status = 'active'
        join public.subscriptions subscription on subscription.workspace_id = workspace.id
          and subscription.status = 'active' and subscription.expires_at > now()
        where workspace.id = message.workspace_id and workspace.status = 'active'
      )
    order by message.created_at
    limit batch_limit
    for update of message skip locked
  ),
  claimed as (
    update public.message_log message
    set delivery_status = 'sending', claimed_at = now(), send_attempts = message.send_attempts + 1,
        sender_id = (select workspace.sender_id from public.workspaces workspace where workspace.id = message.workspace_id),
        body = private.render_message('payment_confirmed', message.workspace_id, jsonb_build_object(
          'tenant_name', (select tenant.full_name from public.tenants tenant where tenant.id = message.tenant_id),
          'amount_minor', (select rent_due.amount_minor from public.rent_dues rent_due where rent_due.id = message.rent_due_id)
        ))
    from picked
    where message.id = picked.id
    returning message.id, message.workspace_id, message.tenant_id, message.body, message.send_attempts
  )
  select claimed.id, sender.provider_session_id, tenant.phone, claimed.body, claimed.send_attempts::integer
  from claimed
  join public.tenants tenant on tenant.id = claimed.tenant_id
  join public.workspaces workspace on workspace.id = claimed.workspace_id
  join public.platform_senders sender on sender.id = workspace.sender_id;
$$;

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
    select workspace.id as workspace_id, workspace.owner_phone, sender.provider_session_id
    from public.workspaces workspace
    join public.platform_senders sender on sender.id = workspace.sender_id and sender.status = 'active'
    join public.subscriptions subscription on subscription.workspace_id = workspace.id
      and subscription.status = 'active' and subscription.expires_at > now()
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
      private.render_message('owner_digest', found_workspace.workspace_id,
        jsonb_build_object('unpaid_count', unpaid_count, 'unpaid_total_minor', unpaid_total_minor)),
      (select max(batched.whatsapp_attempts)::integer from public.notifications batched where batched.id = any(batch_notification_ids));
  end loop;
end;
$$;

-- Phase 4: health check and pause switch

drop function private.worker_list_integrations_to_check();
create function private.worker_list_senders_to_check()
returns table (session_id text)
language sql
security definer
set search_path = ''
as $$
  select sender.provider_session_id
  from public.platform_senders sender
  where sender.provider = 'wapio'
  order by sender.created_at;
$$;

drop function private.worker_record_connection_status(text, text);
create function private.worker_record_connection_status(checked_session_id text, checked_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_sender public.platform_senders;
begin
  if checked_status not in ('connected', 'disconnected') then
    raise exception 'Status must be connected or disconnected.';
  end if;

  select * into found_sender
  from public.platform_senders
  where provider = 'wapio' and provider_session_id = checked_session_id
  for update;

  if found_sender.id is null then
    return 'unknown_session';
  end if;

  if checked_status = 'disconnected' and found_sender.status = 'active' then
    update public.platform_senders
    set status = 'disconnected', last_health_check_at = now(), disconnected_since = clock_timestamp()
    where id = found_sender.id;

    insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status)
    select workspace.id, 'messaging_paused',
      'Messaging is paused. We are fixing it and reminders will resume as soon as it is back.',
      'messaging-paused-' || found_sender.id::text || '-' || floor(extract(epoch from clock_timestamp()))::text,
      'not_needed'
    from public.workspaces workspace
    where workspace.sender_id = found_sender.id and workspace.status = 'active'
    on conflict (workspace_id, dedupe_key) do nothing;

    return 'disconnected';
  end if;

  if checked_status = 'connected' and found_sender.status = 'disconnected' then
    update public.platform_senders
    set status = 'active', last_health_check_at = now(), disconnected_since = null
    where id = found_sender.id;
    return 'connected';
  end if;

  update public.platform_senders set last_health_check_at = now() where id = found_sender.id;
  return 'unchanged';
end;
$$;

-- Operator switch, run from the SQL editor. Pausing stops all sending for every PG on the sender and tells their owners.
-- Resuming sets it back to active. Queued messages stay queued and go out after the resume.
create function private.set_sender_status(target_session_id text, new_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_sender public.platform_senders;
begin
  if new_status not in ('active', 'paused') then
    raise exception 'Status must be active or paused.';
  end if;

  select * into found_sender
  from public.platform_senders
  where provider = 'wapio' and provider_session_id = target_session_id
  for update;
  if found_sender.id is null then
    raise exception 'No sender with this session id.';
  end if;

  if new_status = 'paused' and found_sender.status <> 'paused' then
    update public.platform_senders set status = 'paused' where id = found_sender.id;
    insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status)
    select workspace.id, 'messaging_paused',
      'Messaging is paused. We are fixing it and reminders will resume as soon as it is back.',
      'messaging-paused-' || found_sender.id::text || '-' || floor(extract(epoch from clock_timestamp()))::text,
      'not_needed'
    from public.workspaces workspace
    where workspace.sender_id = found_sender.id and workspace.status = 'active'
    on conflict (workspace_id, dedupe_key) do nothing;
    return 'paused';
  end if;

  if new_status = 'active' and found_sender.status <> 'active' then
    update public.platform_senders set status = 'active', disconnected_since = null where id = found_sender.id;
    return 'active';
  end if;

  return 'unchanged';
end;
$$;

-- The settings page shows the sender state and the Vency number, not a per PG connection.
drop function public.settings_overview();
create function public.settings_overview()
returns table (
  workspace_id uuid,
  workspace_name text,
  owner_email text,
  sender_status text,
  sender_phone text,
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
    coalesce(sender.status, 'pending'),
    sender.phone,
    sender.last_health_check_at,
    found_workspace.reminder_offsets,
    found_workspace.send_window_start,
    found_workspace.send_window_end,
    found_workspace.grace_days,
    plan.name,
    plan.active_tenant_limit,
    (select count(*) from public.tenants tenant where tenant.workspace_id = found_workspace.id and tenant.status = 'active')
  from (select 1) as one
  left join lateral (
    select candidate.status, candidate.phone, candidate.last_health_check_at
    from public.platform_senders candidate
    where candidate.id = found_workspace.sender_id
  ) sender on true
  left join lateral (
    select subscription_plan.name, subscription_plan.active_tenant_limit
    from public.subscriptions subscription
    join public.subscription_plans subscription_plan on subscription_plan.id = subscription.plan_id
    where subscription.workspace_id = found_workspace.id
  ) plan on true;
end;
$$;

-- The dashboard banner asks only "is messaging down for my PG?" without reading the sender table.
create function public.messaging_is_down()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspaces workspace
    join public.platform_senders sender on sender.id = workspace.sender_id
    where private.can_access_workspace(workspace.id) and sender.status <> 'active'
  );
$$;

revoke all on function private.worker_receive_message(text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.worker_log_intake_error(text, text, text) from public, anon, authenticated;
revoke all on function private.worker_apply_verification(text, text, bigint, text) from public, anon, authenticated;
revoke all on function private.worker_render_unreadable_reply(text, text, text) from public, anon, authenticated;
revoke all on function private.claim_due_reminders(integer) from public, anon, authenticated;
revoke all on function private.finish_reminder(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function private.worker_claim_confirmation_messages(integer) from public, anon, authenticated;
revoke all on function private.worker_claim_overdue_alerts() from public, anon, authenticated;
revoke all on function private.worker_list_senders_to_check() from public, anon, authenticated;
revoke all on function private.worker_record_connection_status(text, text) from public, anon, authenticated;
revoke all on function private.set_sender_status(text, text) from public, anon, authenticated, n8n_worker;
revoke all on function public.settings_overview() from public, anon;
revoke all on function public.messaging_is_down() from public, anon;

grant execute on function private.worker_receive_message(text, text, text, text, text) to n8n_worker;
grant execute on function private.worker_log_intake_error(text, text, text) to n8n_worker;
grant execute on function private.worker_apply_verification(text, text, bigint, text) to n8n_worker;
grant execute on function private.worker_render_unreadable_reply(text, text, text) to n8n_worker;
grant execute on function private.claim_due_reminders(integer) to n8n_worker;
grant execute on function private.finish_reminder(uuid, text, text, text, text) to n8n_worker;
grant execute on function private.worker_claim_confirmation_messages(integer) to n8n_worker;
grant execute on function private.worker_claim_overdue_alerts() to n8n_worker;
grant execute on function private.worker_list_senders_to_check() to n8n_worker;
grant execute on function private.worker_record_connection_status(text, text) to n8n_worker;
grant execute on function public.settings_overview() to authenticated;
grant execute on function public.messaging_is_down() to authenticated;
