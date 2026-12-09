-- Client demo: wipes ALL data of one test workspace and rebuilds it as a believable, busy boys' PG in Hyderabad.
-- Edit target_slug if needed, then run the whole file in the Supabase SQL Editor. Safe to run again, it starts with the same wipe.
--
-- What is wiped (only inside the target workspace): tenants, rent terms, rent dues, payment screenshots, payment confirmations,
-- reminder events, WhatsApp message log, notifications, workflow errors and the audit trail.
-- What is kept: the workspace itself, the owner login and membership, the subscription and the WhatsApp integration.
-- It refuses to run on any workspace that is not on a test plan.
--
-- The audit trail and payment confirmations are write-protected by triggers. This script switches those two triggers off for its own
-- transaction to wipe and rebuild them, and switches them back on before it finishes (if anything fails, everything rolls back).
--
-- What is built: 70 tenants (66 active, 4 moved out) at 9,000 (24), 12,000 (28) and 16,000 (18) per month, 3 recent joiners,
-- one rent increase, 2 paused reminders. Over a year of rent history, with about 55 tenants living there from the start, where every Paid month has its payment screenshot, its
-- confirmation (screenshot or marked by the owner) and its WhatsApp messages. Each month's reminders went out on the real schedule
-- and stopped when the tenant paid. This month has Paid, Due, Overdue and Not verified rents, tenants who owe two months,
-- failed screenshots with the reasons the system gives, chat messages, overdue alerts, a WhatsApp disconnect, and a few workflow errors.
--
-- Seeded phone numbers start with 915, and no Indian mobile starts with 5, so the reminders workflow can never message a real person.
-- Notifications are stored as already sent (or not needed) so nothing is queued to the owner's WhatsApp.

do $$
declare
  target_slug text := 'sunrise-boys-pg';   -- EDIT: slug of the test workspace

  today date := (now() at time zone 'Asia/Kolkata')::date;
  first_names text[] := array[
    'Venkata', 'Sai Kiran', 'Srinivas', 'Ravi Teja', 'Naga', 'Harsha', 'Pavan', 'Charan', 'Bhargav', 'Mahesh',
    'Satish', 'Ramesh', 'Anil', 'Prasad', 'Chaitanya', 'Vamsi', 'Sandeep', 'Teja', 'Kalyan', 'Manikanta',
    'Phani', 'Rajesh', 'Surya', 'Lokesh', 'Hemanth', 'Uday', 'Jaswanth', 'Dheeraj', 'Yaswanth', 'Gopi'
  ];
  last_names text[] := array[
    'Reddy', 'Naidu', 'Chowdary', 'Rao', 'Varma', 'Raju', 'Goud', 'Sastry', 'Kumar', 'Yadav',
    'Babu', 'Prasad', 'Murthy', 'Gandham', 'Pasupuleti', 'Kommineni', 'Nalluri', 'Vemula'
  ];
  tenant_notes text[] := array[
    'Software engineer at a Hitec City IT company',
    'Student at JNTU Kukatpally',
    'Works at a Gachibowli startup, sometimes on night shifts',
    'Preparing for Group 1 exams',
    'Parents pay the rent from Vijayawada',
    'Student at Osmania University',
    'Works in Madhapur, shares the room with a cousin',
    'Pays by cash to the warden',
    'Aadhaar copy and photo collected',
    'Prefers a ground-floor room',
    'Intern at a Kondapur software firm',
    'Vegetarian, kitchen informed'
  ];
  chat_texts text[] := array[
    'Anna, rent tomorrow pay chesta',
    'Paid by cash to the warden today',
    'Bro will pay by 5th, salary is delayed',
    'WiFi is not working on the second floor',
    'Can I get a receipt for last month?',
    'Ok sir, thank you',
    'Paid on PhonePe, sending screenshot now',
    'Hello',
    'Water heater in room is not working',
    'Please check, I paid yesterday night'
  ];
  inactive_positions integer[] := array[18, 39, 57, 66];
  paused_positions integer[] := array[9, 47];
  stuck_positions integer[] := array[21, 33, 50];
  overdue_positions integer[] := array[4, 8, 14, 21, 26, 33, 41, 44, 50, 55, 60, 63];
  due_today_positions integer[] := array[2, 11, 29, 37, 54, 58];
  recent_joiner_positions integer[] := array[68, 69, 70];
  rent_change_position integer := 30;

  target_workspace_id uuid;
  workspace_name text;
  workspace_instructions text;
  workspace_grace_days integer;
  workspace_offsets smallint[];
  owner_user_id uuid;
  current_plan_key text;
  seed_plan_id uuid;
  seed_number integer;
  seed_due_day integer;
  rent_minor bigint;
  seed_move_in_month date;
  seed_move_in date;
  seed_move_out date;
  new_tenant_id uuid;
  new_full_name text;
  new_phone text;
  rent_change_from date;
begin
  select id into target_workspace_id from public.workspaces where slug = target_slug;
  if target_workspace_id is null then
    raise exception 'No workspace with slug %. Check target_slug at the top of this file', target_slug;
  end if;

  select plan.key into current_plan_key
  from public.subscriptions subscription
  join public.subscription_plans plan on plan.id = subscription.plan_id
  where subscription.workspace_id = target_workspace_id;
  if current_plan_key is null or current_plan_key not in ('test', 'test-200') then
    raise exception 'Workspace % is not on a test plan (it is on %). The seed only runs on a test workspace', target_slug, current_plan_key;
  end if;

  select user_id into owner_user_id from public.memberships where workspace_id = target_workspace_id order by created_at limit 1;

  insert into public.subscription_plans (key, name, active_tenant_limit, monthly_price_minor)
  values ('test-200', 'Test plan 200', 200, 0)
  on conflict (key) do update set active_tenant_limit = 200
  returning id into seed_plan_id;
  update public.subscriptions set plan_id = seed_plan_id where workspace_id = target_workspace_id;

  alter table public.audit_events disable trigger audit_events_immutable;
  alter table public.payment_confirmations disable trigger payment_confirmations_immutable;

  delete from public.notifications where workspace_id = target_workspace_id;
  delete from public.message_log where workspace_id = target_workspace_id;
  delete from public.workflow_errors where workspace_id = target_workspace_id;
  delete from public.audit_events where workspace_id = target_workspace_id;
  delete from public.tenants where workspace_id = target_workspace_id;

  update public.workspaces
  set payment_instructions = 'Please pay by UPI to the PG account and send the payment screenshot here on WhatsApp. Make sure the 12-digit UPI reference number is visible in the screenshot.'
  where id = target_workspace_id;
  update public.platform_senders
  set last_health_check_at = now() - interval '12 minutes', disconnected_since = null
  where id = (select sender_id from public.workspaces where id = target_workspace_id);

  select name, payment_instructions, grace_days, reminder_offsets
  into workspace_name, workspace_instructions, workspace_grace_days, workspace_offsets
  from public.workspaces where id = target_workspace_id;

  drop table if exists seed_tenants;
  drop table if exists seed_dues;
  drop table if exists seed_submissions;
  drop table if exists seed_reminders;

  create temp table seed_tenants (
    tenant_id uuid, tenant_number integer, full_name text, move_in date, move_out date, paused boolean,
    created_ts timestamptz
  );

  create temp table seed_dues (
    due_id uuid, tenant_id uuid, tenant_number integer, full_name text, paused boolean, move_in date, move_out date,
    due_date date, period_end date, amount_minor bigint, recency integer, h bigint, lag_days integer,
    act_ts timestamptz, state text, method text, payer_app text, reference text, sub_id uuid, in_msg_id text,
    nv_index integer, nv_count integer, grace_ts timestamptz, created_ts timestamptz
  );

  create temp table seed_submissions (
    id uuid, due_id uuid, tenant_id uuid, provider_message_id text, status text, amount_minor bigint, reference text,
    paid_at timestamptz, payer_app text, confidence numeric, review_reason text, resend_count integer,
    created_ts timestamptz, s integer, total integer, rent_amount_minor bigint
  );

  create temp table seed_reminders (
    due_id uuid, tenant_id uuid, day_offset integer, kind text, slot_key text, event_ts timestamptz, failed boolean,
    provider_message_id text, body text
  );

  for seed_number in 1..70 loop
    seed_due_day := (seed_number * 11) % 31 + 1;
    if seed_number = any (overdue_positions) then
      seed_due_day := least(extract(day from today - (5 + array_position(overdue_positions, seed_number) * 2))::integer, 28);
    end if;
    if seed_number = any (due_today_positions) then
      seed_due_day := extract(day from today)::integer;
    end if;
    rent_minor := case
      when seed_number <= 24 then 9000
      when seed_number <= 52 then 12000
      else 16000
    end * 100;

    if seed_number = any (recent_joiner_positions) then
      seed_move_in := today - (4 + (seed_number - 68) * 6);
      seed_due_day := extract(day from seed_move_in)::integer;
    else
      -- Most tenants moved in more than a year ago, so every month on the chart is a full PG. Every sixth tenant joined gradually.
      seed_move_in_month := (date_trunc('month', today::timestamp) - make_interval(months => case when seed_number % 6 = 0 then 2 + seed_number % 10 else 13 + seed_number % 3 end))::date;
      while extract(day from (seed_move_in_month + interval '1 month' - interval '1 day')) < seed_due_day loop
        seed_move_in_month := (seed_move_in_month - interval '1 month')::date;
      end loop;
      seed_move_in := seed_move_in_month + (seed_due_day - 1);
    end if;

    seed_move_out := null;
    if seed_number = any (inactive_positions) then
      seed_move_out := greatest(today - (10 + seed_number % 40), seed_move_in + 30);
    end if;

    new_full_name := first_names[(seed_number - 1) % 30 + 1] || ' ' || last_names[((seed_number - 1) * 7 + (seed_number - 1) / 30) % 18 + 1];
    new_phone := '915' || lpad(((seed_number * 7919 + 40200100) % 1000000000)::text, 9, '0');

    insert into public.tenants (workspace_id, full_name, phone, whatsapp_jid, status, move_in_date, move_out_date, reminders_paused, note, created_at, updated_at)
    values (
      target_workspace_id,
      new_full_name,
      new_phone,
      case when seed_move_out is null then new_phone || '@s.whatsapp.net' end,
      case when seed_move_out is null then 'active' else 'inactive' end,
      seed_move_in,
      seed_move_out,
      seed_number = any (paused_positions),
      case when seed_number % 5 <> 0 then tenant_notes[(seed_number * 3) % 12 + 1] end,
      ((seed_move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata',
      ((seed_move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata'
    )
    returning id into new_tenant_id;

    insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from, created_at)
    values (target_workspace_id, new_tenant_id, rent_minor, seed_due_day, seed_move_in, ((seed_move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata');

    insert into seed_tenants
    values (new_tenant_id, seed_number, new_full_name, seed_move_in, seed_move_out, seed_number = any (paused_positions),
      ((seed_move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata');

    insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details, created_at)
    values (target_workspace_id, owner_user_id, case when owner_user_id is null then 'system' else 'owner' end,
      'tenant_created', 'tenant', new_tenant_id,
      jsonb_build_object('full_name', new_full_name, 'monthly_rent_minor', rent_minor, 'move_in_date', seed_move_in),
      ((seed_move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata');

    if seed_number = rent_change_position then
      rent_change_from := private.due_date_in_month((date_trunc('month', today::timestamp) - interval '1 month')::date, seed_due_day);
      insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from, created_at)
      values (target_workspace_id, new_tenant_id, rent_minor + 100000, seed_due_day, rent_change_from,
        ((rent_change_from - 6)::timestamp + interval '16 hours') at time zone 'Asia/Kolkata');
      insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details, created_at)
      values (target_workspace_id, owner_user_id, case when owner_user_id is null then 'system' else 'owner' end,
        'rent_changed', 'tenant', new_tenant_id,
        jsonb_build_object('amount_minor', rent_minor + 100000, 'effective_from', rent_change_from),
        ((rent_change_from - 6)::timestamp + interval '16 hours') at time zone 'Asia/Kolkata');
    end if;

    if seed_number = any (paused_positions) then
      insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, created_at)
      values (target_workspace_id, owner_user_id, case when owner_user_id is null then 'system' else 'owner' end,
        'reminders_paused', 'tenant', new_tenant_id,
        ((today - 12 - seed_number % 5)::timestamp + interval '18 hours') at time zone 'Asia/Kolkata');
    end if;

    if seed_number = any (inactive_positions) then
      insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details, created_at)
      values (target_workspace_id, owner_user_id, case when owner_user_id is null then 'system' else 'owner' end,
        'tenant_deactivated', 'tenant', new_tenant_id,
        jsonb_build_object('move_out_date', seed_move_out),
        (seed_move_out::timestamp + interval '10 hours') at time zone 'Asia/Kolkata');
    end if;
  end loop;

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details, created_at)
  values (target_workspace_id, owner_user_id, case when owner_user_id is null then 'system' else 'owner' end,
    'reminder_settings_changed', 'workspace', target_workspace_id,
    jsonb_build_object(
      'old', jsonb_build_object('reminder_offsets', array[-1, 0, 3], 'send_window_start', '09:00:00', 'send_window_end', '20:00:00', 'grace_days', 5),
      'new', jsonb_build_object('reminder_offsets', workspace_offsets, 'send_window_start', '09:00:00', 'send_window_end', '20:00:00', 'grace_days', workspace_grace_days)
    ),
    ((today - 118)::timestamp + interval '19 hours') at time zone 'Asia/Kolkata');

  insert into seed_dues (due_id, tenant_id, tenant_number, full_name, paused, move_in, move_out, due_date, period_end, amount_minor, recency, h)
  select
    gen_random_uuid(),
    tenant.tenant_id,
    tenant.tenant_number,
    tenant.full_name,
    tenant.paused,
    tenant.move_in,
    tenant.move_out,
    term.due_date,
    private.due_date_in_month((month.month_start + interval '1 month')::date, term.due_day),
    term.amount_minor,
    (row_number() over (partition by tenant.tenant_id order by term.due_date desc))::integer,
    abs(hashtext(tenant.tenant_id::text || term.due_date::text)::bigint)
  from seed_tenants tenant
  cross join lateral (
    select series.month_start::date as month_start
    from generate_series(
      date_trunc('month', tenant.move_in::timestamp),
      date_trunc('month', (today + 2)::timestamp),
      interval '1 month'
    ) as series (month_start)
  ) month
  cross join lateral (
    select
      rent_terms.amount_minor,
      rent_terms.due_day,
      private.due_date_in_month(month.month_start, rent_terms.due_day) as due_date
    from public.tenant_rent_terms rent_terms
    where rent_terms.tenant_id = tenant.tenant_id
      and rent_terms.effective_from <= private.due_date_in_month(month.month_start, rent_terms.due_day)
    order by rent_terms.effective_from desc
    limit 1
  ) term
  where term.due_date between tenant.move_in and today + 2
    and (tenant.move_out is null or term.due_date < tenant.move_out);

  update seed_dues set lag_days = case
    when tenant_number % 10 <= 4 then (h % 2)::integer
    when tenant_number % 10 <= 6 then (1 + h % 2)::integer
    when tenant_number % 10 <= 8 then (2 + h % 3)::integer
    else (4 + h % 5)::integer
  end;

  update seed_dues
  set act_ts = ((due_date + lag_days)::timestamp + make_interval(hours => (8 + (h / 7) % 13)::integer, mins => ((h / 13) % 60)::integer)) at time zone 'Asia/Kolkata';

  update seed_dues set act_ts = 'infinity'::timestamptz
  where tenant_number = any (stuck_positions) and recency <= 2;
  update seed_dues set act_ts = 'infinity'::timestamptz
  where tenant_number = any (overdue_positions) and recency = 1;
  update seed_dues set act_ts = 'infinity'::timestamptz
  where tenant_number = any (due_today_positions) and recency = 1;

  with picked as (
    select due_id, (row_number() over (order by tenant_number))::integer as picked_index
    from seed_dues
    where recency = 1 and due_date <= today and move_out is null and tenant_number % 7 = 3
      and not (tenant_number = any (stuck_positions))
  )
  update seed_dues due
  set nv_index = picked.picked_index,
      nv_count = case when picked.picked_index in (2, 7) then 3 when picked.picked_index in (4, 6) then 2 else 1 end,
      act_ts = least(due.act_ts, now() - interval '2 hours' - (picked.picked_index * interval '1 hour'))
  from picked
  where picked.due_id = due.due_id and picked.picked_index <= 8;

  update seed_dues set act_ts = least(act_ts, now() - interval '1 day') where move_out is not null;

  update seed_dues set state = case
    when nv_index is not null then 'not_verified'
    when act_ts <= now() then 'paid'
    else 'unpaid'
  end;

  update seed_dues
  set method = case when tenant_number % 4 = 0 and owner_user_id is not null then 'owner_manual' else 'screenshot_auto' end,
      payer_app = (array['PhonePe', 'Google Pay', 'Paytm', 'BHIM'])[1 + (tenant_number * 3 / 2) % 4],
      in_msg_id = 'A5' || upper(substr(md5(due_id::text || 'in'), 1, 30))
  where state = 'paid';

  update seed_dues
  set reference = '4' || lpad(((('x' || substr(md5(due_id::text), 1, 12))::bit(48)::bigint) % 100000000000)::text, 11, '0'),
      sub_id = gen_random_uuid()
  where state = 'paid' and method = 'screenshot_auto';

  update seed_dues
  set grace_ts = ((due_date + workspace_grace_days + 1)::timestamp + interval '9 hours 30 minutes') at time zone 'Asia/Kolkata'
  where move_out is null;
  update seed_dues set grace_ts = null where grace_ts > now() or grace_ts >= act_ts;

  update seed_dues
  set created_ts = greatest(
    ((due_date - 2)::timestamp + interval '6 hours') at time zone 'Asia/Kolkata',
    ((move_in - 1)::timestamp + interval '11 hours') at time zone 'Asia/Kolkata'
  );

  insert into public.rent_dues (id, workspace_id, tenant_id, due_date, period_start, period_end, amount_minor, status, grace_alert_sent_at, created_at, updated_at)
  select
    due_id, target_workspace_id, tenant_id, due_date, due_date, period_end, amount_minor,
    case state when 'paid' then 'paid' when 'not_verified' then 'not_verified' else 'unpaid' end,
    grace_ts,
    created_ts,
    case when state in ('paid', 'not_verified') then act_ts else created_ts end
  from seed_dues;

  insert into seed_submissions (id, due_id, tenant_id, provider_message_id, status, amount_minor, reference, paid_at, payer_app,
    confidence, review_reason, resend_count, created_ts, s, total, rent_amount_minor)
  select
    due.sub_id, due.due_id, due.tenant_id, due.in_msg_id, 'verified', due.amount_minor, due.reference,
    due.act_ts - interval '4 minutes', due.payer_app, 0.900 + (due.h % 10) / 100.0, null, 0,
    due.act_ts - interval '40 seconds', 1, 1, due.amount_minor
  from seed_dues due
  where due.state = 'paid' and due.method = 'screenshot_auto';

  insert into seed_submissions (id, due_id, tenant_id, provider_message_id, status, amount_minor, reference, paid_at, payer_app,
    confidence, review_reason, resend_count, created_ts, s, total, rent_amount_minor)
  select
    gen_random_uuid(),
    due.due_id,
    due.tenant_id,
    'A5' || upper(substr(md5(due.due_id::text || series.s::text), 1, 30)),
    'failed',
    case due.nv_index % 5
      when 0 then due.amount_minor / 2
      when 3 then null
      when 4 then due.amount_minor - 100000
      else due.amount_minor
    end,
    case due.nv_index % 5
      when 1 then null
      when 2 then '4' || lpad(((('x' || substr(md5(due.tenant_id::text || 'old'), 1, 12))::bit(48)::bigint) % 100000000000)::text, 11, '0')
      else '4' || lpad(((('x' || substr(md5(due.due_id::text || series.s::text), 1, 12))::bit(48)::bigint) % 100000000000)::text, 11, '0')
    end,
    due.act_ts - ((due.nv_count - series.s) * interval '7 hours') - interval '4 minutes',
    (array['PhonePe', 'Google Pay', 'Paytm', 'BHIM'])[1 + (due.tenant_number * 3 / 2) % 4],
    0.600 + (due.h % 30) / 100.0,
    case due.nv_index % 5
      when 0 then 'Read ₹' || to_char(due.amount_minor / 200, 'FM99,999') || ', rent is ₹' || to_char(due.amount_minor / 100, 'FM99,999')
      when 1 then 'No payment reference found on the screenshot'
      when 2 then 'This payment reference was already used'
      when 3 then 'Could not read the amount, rent is ₹' || to_char(due.amount_minor / 100, 'FM99,999')
      else 'Read ₹' || to_char((due.amount_minor - 100000) / 100, 'FM99,999') || ', rent is ₹' || to_char(due.amount_minor / 100, 'FM99,999')
    end,
    least(series.s, 2),
    due.act_ts - ((due.nv_count - series.s) * interval '7 hours'),
    series.s,
    due.nv_count,
    due.amount_minor
  from seed_dues due
  cross join lateral generate_series(1, due.nv_count) as series (s)
  where due.state = 'not_verified';

  insert into public.payment_submissions (id, workspace_id, tenant_id, rent_due_id, provider_message_id, status, resend_count,
    extracted_amount_minor, extracted_reference, extracted_paid_at, extracted_payer_app, extraction_confidence, extraction_raw,
    review_reason, created_at, updated_at)
  select
    id, target_workspace_id, tenant_id, due_id, provider_message_id, status, resend_count,
    amount_minor, reference, paid_at, payer_app, confidence,
    jsonb_build_object('amount', amount_minor / 100, 'reference', reference, 'app', payer_app, 'status', case when status = 'verified' then 'success' else 'unclear' end),
    review_reason, created_ts, created_ts + interval '6 seconds'
  from seed_submissions;

  insert into public.payment_confirmations (workspace_id, rent_due_id, submission_id, amount_minor, method, source_reference, confirmed_by, confirmed_at)
  select
    target_workspace_id, due_id, sub_id, amount_minor, method,
    reference,
    case when method = 'owner_manual' then owner_user_id end,
    act_ts
  from seed_dues
  where state = 'paid';

  insert into seed_reminders
  select
    due.due_id,
    due.tenant_id,
    offsets.day_offset,
    case when offsets.day_offset < 0 then 'upcoming' when offsets.day_offset = 0 then 'due_today' else 'overdue' end,
    'd' || offsets.day_offset::text,
    event.event_ts,
    (due.h + offsets.day_offset * 17) % 83 = 0 and event.event_ts < now() - interval '3 days',
    'R5' || upper(substr(md5(due.due_id::text || offsets.day_offset::text), 1, 30)),
    case
      when offsets.day_offset = -1 then 'Hi ' || due.full_name || ', a gentle reminder from ' || workspace_name || ': your rent of ₹' || to_char(due.amount_minor / 100, 'FM99,999')
        || ' is due tomorrow (' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ') for ' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ' to ' || trim(to_char(due.period_end - 1, 'FMDD Mon YYYY')) || '.'
      when offsets.day_offset < -1 then 'Hi ' || due.full_name || ', a gentle reminder from ' || workspace_name || ': your rent of ₹' || to_char(due.amount_minor / 100, 'FM99,999')
        || ' is due in ' || (-offsets.day_offset) || ' days (' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ') for ' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ' to ' || trim(to_char(due.period_end - 1, 'FMDD Mon YYYY')) || '.'
      when offsets.day_offset = 0 then 'Hi ' || due.full_name || ', your rent of ₹' || to_char(due.amount_minor / 100, 'FM99,999') || ' at ' || workspace_name
        || ' is due today (' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ') for ' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ' to ' || trim(to_char(due.period_end - 1, 'FMDD Mon YYYY')) || '.'
      else 'Hi ' || due.full_name || ', your rent of ₹' || to_char(due.amount_minor / 100, 'FM99,999') || ' at ' || workspace_name
        || ' was due on ' || trim(to_char(due.due_date, 'FMDD Mon YYYY')) || ' (' || offsets.day_offset || ' days ago). Please pay at the earliest.'
    end || E'\n\n' || workspace_instructions
  from seed_dues due
  cross join lateral unnest(workspace_offsets) as offsets (day_offset)
  cross join lateral (
    select (((due.due_date + offsets.day_offset)::timestamp + make_interval(mins => (540 + (due.h + offsets.day_offset * 17) % 75)::integer)) at time zone 'Asia/Kolkata') as event_ts
  ) event
  where not due.paused
    and due.due_date > due.move_in
    and event.event_ts <= now()
    and event.event_ts < due.act_ts
    and (due.move_out is null or due.due_date + offsets.day_offset < due.move_out);

  insert into public.reminder_events (workspace_id, rent_due_id, slot_key, kind, status, attempts, provider_message_id, error, created_at, updated_at)
  select
    target_workspace_id, due_id, slot_key, kind,
    case when failed then 'failed' else 'sent' end,
    case when failed then 3 else 1 end,
    case when not failed then provider_message_id end,
    case when failed then 'Wapio returned 429: too many requests' end,
    event_ts, event_ts + interval '4 seconds'
  from seed_reminders;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, provider_message_id, delivery_status, created_at)
  select target_workspace_id, tenant_id, null, 'out', 'reminder_' || kind, body, provider_message_id, 'sent', event_ts + interval '4 seconds'
  from seed_reminders
  where not failed;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, provider_message_id, delivery_status, created_at)
  select target_workspace_id, tenant_id, null, 'in', 'image', null, provider_message_id, 'received', created_ts
  from seed_submissions;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, delivery_status, created_at)
  select target_workspace_id, tenant_id, null, 'out', 'screenshot_received',
    'We have received your payment screenshot and it is being checked.', 'sent', created_ts + interval '2 seconds'
  from seed_submissions;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, delivery_status, created_at)
  select target_workspace_id, tenant_id, null, 'out', 'resend_request',
    'We could not verify your payment. Please send a clearer screenshot.', 'sent', created_ts + interval '25 seconds'
  from seed_submissions
  where status = 'failed' and s <= 2;

  insert into public.message_log (workspace_id, tenant_id, rent_due_id, direction, kind, body, delivery_status, created_at)
  select target_workspace_id, tenant_id, due_id, 'out', 'payment_confirmed',
    'Thank you ' || full_name || ', your payment of ₹' || to_char(amount_minor / 100, 'FM99,999') || ' is confirmed.', 'sent', act_ts + interval '2 seconds'
  from seed_dues
  where state = 'paid';

  with chatty as (
    select tenant.tenant_id, tenant.full_name, tenant.tenant_number,
      (row_number() over (order by tenant.tenant_number))::integer as chat_index
    from seed_tenants tenant
    where tenant.move_out is null and tenant.tenant_number % 2 = 0
  ),
  chats as (
    select chatty.*,
      now() - make_interval(days => (chatty.chat_index * 37) % 40, hours => (chatty.chat_index * 5) % 11, mins => (chatty.chat_index * 13) % 60) as chat_ts
    from chatty
    where chatty.chat_index <= 30
  ),
  incoming as (
    insert into public.message_log (workspace_id, tenant_id, direction, kind, body, provider_message_id, delivery_status, created_at)
    select target_workspace_id, chats.tenant_id, 'in', 'text', chat_texts[1 + chats.tenant_number % 10],
      'A5' || upper(substr(md5(chats.tenant_id::text || 'chat'), 1, 30)), 'received', chats.chat_ts
    from chats
    returning tenant_id
  )
  insert into public.message_log (workspace_id, tenant_id, direction, kind, body, delivery_status, created_at)
  select target_workspace_id, chats.tenant_id, 'out', 'help',
    'Hi ' || chats.full_name || ', to pay your rent, please send a screenshot of your payment here.', 'sent', chats.chat_ts + interval '3 seconds'
  from chats;

  insert into public.message_log (workspace_id, tenant_id, direction, kind, body, provider_message_id, delivery_status, created_at)
  values
    (target_workspace_id, null, 'in', 'image', null, 'A5' || upper(substr(md5('unknown-1'), 1, 30)), 'ignored', now() - interval '6 days 4 hours'),
    (target_workspace_id, null, 'in', 'text', 'Is there any single room available for next month?', 'A5' || upper(substr(md5('unknown-2'), 1, 30)), 'ignored', now() - interval '12 days 2 hours'),
    (target_workspace_id, null, 'in', 'text', 'Hi, what is the rent for a double sharing room?', 'A5' || upper(substr(md5('unknown-3'), 1, 30)), 'ignored', now() - interval '2 days 7 hours');

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id,
    whatsapp_status, read_at, created_at)
  select
    target_workspace_id, 'payment_confirmed',
    full_name || ' paid ₹' || to_char(amount_minor / 100, 'FM99,999') || case when method = 'owner_manual' then ' (marked Paid by you).' else ' (confirmed from screenshot).' end,
    'confirmed-' || due_id, tenant_id, due_id, sub_id, 'not_needed',
    case when act_ts < now() - interval '2 days' then act_ts + interval '3 hours' end,
    act_ts
  from seed_dues
  where state = 'paid' and act_ts >= now() - interval '30 days';

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id,
    whatsapp_status, whatsapp_attempts, read_at, created_at)
  select
    target_workspace_id, 'grace_period_passed', full_name || ' is overdue', 'grace-' || due_id, tenant_id, due_id,
    'sent', 1,
    case when grace_ts < now() - interval '2 days' then grace_ts + interval '2 hours' end,
    grace_ts
  from seed_dues
  where grace_ts is not null and grace_ts >= now() - interval '75 days';

  insert into public.notifications (workspace_id, kind, body, dedupe_key, related_tenant_id, related_rent_due_id, related_submission_id,
    whatsapp_status, created_at)
  select
    target_workspace_id, 'verification_failed',
    due.full_name || '''s payment could not be verified: ' || submission.review_reason,
    'failed-' || due.due_id || '-final', due.tenant_id, due.due_id, submission.id, 'not_needed', submission.created_ts + interval '30 seconds'
  from seed_dues due
  join seed_submissions submission on submission.due_id = due.due_id and submission.s = due.nv_count
  where due.state = 'not_verified' and due.nv_count = 3;

  insert into public.notifications (workspace_id, kind, body, dedupe_key, whatsapp_status, read_at, created_at)
  values
    (target_workspace_id, 'whatsapp_disconnected', 'WhatsApp is disconnected. Reminders and replies are paused until you reconnect.',
      'whatsapp-disconnected-' || gen_random_uuid()::text, 'not_needed', now() - interval '16 days' + interval '1 hour', now() - interval '16 days'),
    (target_workspace_id, 'workflow_failure', 'The overdue alert could not be sent on WhatsApp.',
      'overdue-alert-failed:' || gen_random_uuid()::text, 'not_needed', now() - interval '9 days' + interval '2 hours', now() - interval '9 days');

  insert into public.workflow_errors (workspace_id, workflow_name, execution_id, node_name, message, created_at)
  values
    (target_workspace_id, 'PG Management - Rent Reminders - Send (Hourly)', '48213', 'Send WhatsApp message', 'Wapio returned 429: too many requests', now() - interval '23 days 3 hours'),
    (target_workspace_id, 'PG Management - Intake - Incoming WhatsApp', '48977', 'Read screenshot', 'The AI model took too long to answer (timeout after 30s)', now() - interval '17 days 5 hours'),
    (target_workspace_id, 'PG Management - Escalation - Overdue Alerts', '49310', 'Send alert', 'Wapio session was disconnected', now() - interval '16 days 1 hour'),
    (target_workspace_id, 'PG Management - Rent Reminders - Send (Hourly)', '49702', 'Send WhatsApp message', 'Wapio returned 429: too many requests', now() - interval '11 days 2 hours'),
    (target_workspace_id, 'PG Management - Confirmation - Send Paid Message', '50188', 'Send WhatsApp message', 'Wapio returned 502 Bad Gateway', now() - interval '5 days 6 hours');

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details, created_at)
  select target_workspace_id, owner_user_id, 'owner', 'rent_marked_paid', 'tenant', tenant_id,
    jsonb_build_object('rent_due_id', due_id, 'amount_minor', amount_minor), act_ts
  from seed_dues
  where state = 'paid' and method = 'owner_manual';

  alter table public.audit_events enable trigger audit_events_immutable;
  alter table public.payment_confirmations enable trigger payment_confirmations_immutable;

  drop table seed_tenants;
  drop table seed_dues;
  drop table seed_submissions;
  drop table seed_reminders;

  raise notice 'Reset and seeded % (%)', target_slug, target_workspace_id;
end
$$;

select 'tenants' as what, count(*)::text as value from public.tenants where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'rent dues', count(*)::text from public.rent_dues where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'payment screenshots', count(*)::text from public.payment_submissions where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'payment confirmations', count(*)::text from public.payment_confirmations where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'reminder events', count(*)::text from public.reminder_events where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'whatsapp messages', count(*)::text from public.message_log where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'notifications (unread ' || count(*) filter (where read_at is null) || ')', count(*)::text from public.notifications where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'audit events', count(*)::text from public.audit_events where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
union all select 'workflow errors', count(*)::text from public.workflow_errors where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg');

select display_label, count(*) as tenants
from public.tenant_list_v
where workspace_id = (select id from public.workspaces where slug = 'sunrise-boys-pg')
group by display_label
order by display_label;
