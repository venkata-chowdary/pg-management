-- Migration 4: owner writes for tenants go through functions, plus the tenant list view and filter counts.
-- Not applied by Claude. Run the whole file once in the Supabase SQL Editor.

drop policy tenants_owner_write on public.tenants;
drop policy tenant_rent_terms_owner_write on public.tenant_rent_terms;

revoke all on public.tenants from authenticated;
revoke all on public.tenant_rent_terms from authenticated;
grant select on
  public.tenants,
  public.tenant_rent_terms,
  public.rent_dues,
  public.payment_submissions,
  public.reminder_events,
  public.audit_events,
  public.workspaces,
  public.subscriptions,
  public.subscription_plans
to authenticated;

create function private.normalize_phone(raw_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits text := regexp_replace(coalesce(raw_phone, ''), '\D', '', 'g');
begin
  if length(digits) = 11 and left(digits, 1) = '0' then
    digits := substr(digits, 2);
  end if;
  if length(digits) = 10 then
    return '91' || digits;
  end if;
  if length(digits) = 12 and left(digits, 2) = '91' then
    return digits;
  end if;
  raise exception 'Enter 10 digits. This number has %.', length(digits) using hint = 'phone';
end;
$$;

create function private.owned_tenant(target_tenant_id uuid)
returns public.tenants
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_tenant public.tenants;
begin
  select * into found_tenant from public.tenants where id = target_tenant_id for update;
  if found_tenant.id is null or not private.can_access_workspace(found_tenant.workspace_id) then
    raise exception 'Tenant not found.';
  end if;
  return found_tenant;
end;
$$;

create function public.create_tenant(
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

create function public.update_tenant(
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

create function public.change_rent(
  target_tenant_id uuid,
  new_amount_minor bigint,
  new_effective_from date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_tenant public.tenants := private.owned_tenant(target_tenant_id);
  workspace_today date;
  current_due_day smallint;
  new_term_id uuid;
begin
  if existing_tenant.status <> 'active' then
    raise exception 'This tenant is inactive.';
  end if;
  if new_amount_minor is null or new_amount_minor <= 0 then
    raise exception 'Enter a rent above zero.' using hint = 'monthly_rent';
  end if;

  select (now() at time zone workspace.timezone)::date into workspace_today
  from public.workspaces workspace
  where workspace.id = existing_tenant.workspace_id;
  if new_effective_from is null or new_effective_from < workspace_today then
    raise exception 'The new rent cannot start in the past.' using hint = 'effective_from';
  end if;

  if exists (
    select 1 from public.tenant_rent_terms
    where tenant_id = existing_tenant.id and effective_from = new_effective_from
  ) then
    raise exception 'A rent change already starts on this date.' using hint = 'effective_from';
  end if;

  select due_day into current_due_day
  from public.tenant_rent_terms
  where tenant_id = existing_tenant.id
  order by effective_from desc
  limit 1;

  insert into public.tenant_rent_terms (workspace_id, tenant_id, amount_minor, due_day, effective_from)
  values (existing_tenant.workspace_id, existing_tenant.id, new_amount_minor, current_due_day, new_effective_from)
  returning id into new_term_id;

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
  values (existing_tenant.workspace_id, auth.uid(), 'owner', 'rent_changed', 'tenant', existing_tenant.id,
    jsonb_build_object('amount_minor', new_amount_minor, 'effective_from', new_effective_from));

  return new_term_id;
end;
$$;

create function public.set_reminders_paused(
  target_tenant_id uuid,
  paused boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_tenant public.tenants := private.owned_tenant(target_tenant_id);
begin
  if existing_tenant.status <> 'active' then
    raise exception 'This tenant is inactive.';
  end if;
  if paused is null or paused = existing_tenant.reminders_paused then
    return;
  end if;

  update public.tenants set reminders_paused = paused where id = existing_tenant.id;

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id)
  values (existing_tenant.workspace_id, auth.uid(), 'owner',
    case when paused then 'reminders_paused' else 'reminders_resumed' end, 'tenant', existing_tenant.id);
end;
$$;

create function public.deactivate_tenant(
  target_tenant_id uuid,
  tenant_move_out_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_tenant public.tenants := private.owned_tenant(target_tenant_id);
begin
  if existing_tenant.status <> 'active' then
    raise exception 'This tenant is already inactive.';
  end if;
  if tenant_move_out_date is null then
    raise exception 'Pick the move-out date.' using hint = 'move_out_date';
  end if;
  if tenant_move_out_date < existing_tenant.move_in_date then
    raise exception 'The move-out date cannot be before the move-in date.' using hint = 'move_out_date';
  end if;

  update public.tenants
  set status = 'inactive', move_out_date = tenant_move_out_date
  where id = existing_tenant.id;

  insert into public.audit_events (workspace_id, actor_user_id, actor_kind, action, entity_type, entity_id, details)
  values (existing_tenant.workspace_id, auth.uid(), 'owner', 'tenant_deactivated', 'tenant', existing_tenant.id,
    jsonb_build_object('move_out_date', tenant_move_out_date));
end;
$$;

create view public.tenant_list_v with (security_invoker = true) as
select
  tenant.id as tenant_id,
  tenant.workspace_id,
  tenant.full_name,
  tenant.phone,
  tenant.status = 'active' as active,
  tenant.reminders_paused,
  tenant.move_in_date,
  tenant.move_out_date,
  rent_term.amount_minor as current_rent_minor,
  rent_term.due_day,
  rent_due.id as rent_due_id,
  rent_due.due_date,
  rent_due.period_start,
  rent_due.period_end,
  rent_due.amount_minor as rent_due_amount_minor,
  rent_due.status as rent_due_status,
  case
    when tenant.status = 'inactive' then 'inactive'
    when rent_due.id is null then 'none'
    when rent_due.status = 'pending' and rent_due.due_date > local_day.today then 'upcoming'
    else rent_due.status
  end as display_label,
  case
    when rent_due.status <> 'paid' then local_day.today - rent_due.due_date - workspace.grace_days
  end as overdue_days,
  case
    when tenant.status = 'inactive' then 8
    when rent_due.id is null then 7
    when rent_due.status = 'under_review' then 1
    when rent_due.status = 'submitted' then 2
    when rent_due.status = 'pending' and local_day.today - rent_due.due_date - workspace.grace_days > 0 then 3
    when rent_due.status = 'pending' and rent_due.due_date <= local_day.today then 4
    when rent_due.status = 'pending' then 5
    else 6
  end::smallint as sort_rank
from public.tenants tenant
join public.workspaces workspace on workspace.id = tenant.workspace_id
cross join lateral (select (now() at time zone workspace.timezone)::date as today) local_day
left join lateral (
  select terms.amount_minor, terms.due_day
  from public.tenant_rent_terms terms
  where terms.tenant_id = tenant.id
  order by
    terms.effective_from > local_day.today,
    case when terms.effective_from <= local_day.today then terms.effective_from end desc,
    terms.effective_from
  limit 1
) rent_term on true
left join lateral (
  select dues.id, dues.due_date, dues.period_start, dues.period_end, dues.amount_minor, dues.status
  from public.rent_dues dues
  where dues.tenant_id = tenant.id
  order by
    dues.status = 'paid',
    case when dues.status <> 'paid' then dues.due_date end,
    dues.due_date desc
  limit 1
) rent_due on true;

create function public.tenant_counts(target_workspace_id uuid)
returns table (
  all_active bigint,
  overdue bigint,
  under_review bigint,
  submitted bigint,
  pending bigint,
  paid bigint,
  paused bigint,
  inactive bigint,
  active_tenant_limit integer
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
    count(*) filter (where listed.active),
    count(*) filter (where listed.active and listed.overdue_days > 0),
    count(*) filter (where listed.active and listed.rent_due_status = 'under_review'),
    count(*) filter (where listed.active and listed.rent_due_status = 'submitted'),
    count(*) filter (where listed.active and listed.rent_due_status = 'pending'),
    count(*) filter (where listed.active and listed.rent_due_status = 'paid'),
    count(*) filter (where listed.active and listed.reminders_paused),
    count(*) filter (where not listed.active),
    (
      select plan.active_tenant_limit
      from public.subscriptions subscription
      join public.subscription_plans plan on plan.id = subscription.plan_id
      where subscription.workspace_id = target_workspace_id
    )
  from public.tenant_list_v listed
  where listed.workspace_id = target_workspace_id;
end;
$$;

revoke all on function private.normalize_phone(text) from public;
revoke all on function private.owned_tenant(uuid) from public;

revoke all on function public.create_tenant(uuid, text, text, bigint, date, text) from public, anon;
revoke all on function public.update_tenant(uuid, text, text, text) from public, anon;
revoke all on function public.change_rent(uuid, bigint, date) from public, anon;
revoke all on function public.set_reminders_paused(uuid, boolean) from public, anon;
revoke all on function public.deactivate_tenant(uuid, date) from public, anon;
revoke all on function public.tenant_counts(uuid) from public, anon;
revoke all on public.tenant_list_v from public, anon;

grant execute on function public.create_tenant(uuid, text, text, bigint, date, text) to authenticated;
grant execute on function public.update_tenant(uuid, text, text, text) to authenticated;
grant execute on function public.change_rent(uuid, bigint, date) to authenticated;
grant execute on function public.set_reminders_paused(uuid, boolean) to authenticated;
grant execute on function public.deactivate_tenant(uuid, date) to authenticated;
grant execute on function public.tenant_counts(uuid) to authenticated;
grant select on public.tenant_list_v to authenticated;
