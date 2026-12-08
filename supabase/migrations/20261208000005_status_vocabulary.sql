-- Migration 5: one status vocabulary everywhere. See docs/status-spec.md.
-- Rent due stored status: unpaid, not_verified, paid. Screenshot status: received, verified, failed.

alter table public.rent_dues drop constraint rent_dues_status_check;
update public.rent_dues set status = 'not_verified' where status in ('submitted', 'under_review');
update public.rent_dues set status = 'unpaid' where status = 'pending';
alter table public.rent_dues add constraint rent_dues_status_check check (status in ('unpaid', 'not_verified', 'paid'));
alter table public.rent_dues alter column status set default 'unpaid';

alter table public.payment_submissions drop constraint payment_submissions_status_check;
update public.payment_submissions set status = 'received' where status in ('received', 'extracting');
update public.payment_submissions set status = 'verified' where status = 'matched';
update public.payment_submissions set status = 'failed' where status in ('needs_resend', 'under_review', 'closed');
alter table public.payment_submissions add constraint payment_submissions_status_check check (status in ('received', 'verified', 'failed'));

alter table public.payment_confirmations drop constraint payment_confirmations_method_check;
update public.payment_confirmations set method = 'screenshot_auto' where method = 'trusted_source';
alter table public.payment_confirmations add constraint payment_confirmations_method_check check (method in ('owner_manual', 'screenshot_auto'));

alter table public.notifications drop constraint notifications_kind_check;
update public.notifications set kind = 'verification_failed' where kind = 'review_needed';
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('verification_failed', 'grace_period_passed', 'payment_confirmed', 'whatsapp_disconnected', 'workflow_failure'));

create function private.rent_due_label(rent_status text, rent_due_date date, today date, grace_days integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when rent_status = 'paid' then 'paid'
    when rent_status = 'not_verified' then 'not_verified'
    when rent_due_date > today then 'upcoming'
    when today - rent_due_date - grace_days > 0 then 'overdue'
    else 'due'
  end;
$$;

revoke all on function private.rent_due_label(text, date, date, integer) from public;
grant execute on function private.rent_due_label(text, date, date, integer) to authenticated;

create or replace view public.tenant_list_v with (security_invoker = true) as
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
  state.label as display_label,
  case
    when rent_due.status <> 'paid' then local_day.today - rent_due.due_date - workspace.grace_days
  end as overdue_days,
  case state.label
    when 'not_verified' then 1
    when 'overdue' then 2
    when 'due' then 3
    when 'upcoming' then 4
    when 'paid' then 5
    when 'none' then 6
    else 7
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
) rent_due on true
cross join lateral (
  select case
    when tenant.status = 'inactive' then 'inactive'
    when rent_due.id is null then 'none'
    else private.rent_due_label(rent_due.status, rent_due.due_date, local_day.today, workspace.grace_days)
  end as label
) state;

create view public.rent_dues_v with (security_invoker = true) as
select
  dues.id,
  dues.workspace_id,
  dues.tenant_id,
  dues.due_date,
  dues.period_start,
  dues.period_end,
  dues.amount_minor,
  dues.status,
  private.rent_due_label(dues.status, dues.due_date, local_day.today, workspace.grace_days) as display_label,
  case
    when dues.status <> 'paid' then local_day.today - dues.due_date - workspace.grace_days
  end as overdue_days
from public.rent_dues dues
join public.workspaces workspace on workspace.id = dues.workspace_id
cross join lateral (select (now() at time zone workspace.timezone)::date as today) local_day;

revoke all on public.rent_dues_v from public, anon;
grant select on public.rent_dues_v to authenticated;

drop function public.tenant_counts(uuid);

create function public.tenant_counts(target_workspace_id uuid)
returns table (
  all_active bigint,
  overdue bigint,
  due bigint,
  upcoming bigint,
  not_verified bigint,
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
    count(*) filter (where listed.active and listed.display_label = 'overdue'),
    count(*) filter (where listed.active and listed.display_label = 'due'),
    count(*) filter (where listed.active and listed.display_label = 'upcoming'),
    count(*) filter (where listed.active and listed.display_label = 'not_verified'),
    count(*) filter (where listed.active and listed.display_label = 'paid'),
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

revoke all on function public.tenant_counts(uuid) from public, anon;
grant execute on function public.tenant_counts(uuid) to authenticated;
