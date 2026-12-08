-- Migration 13: rent_history_totals also returns the rents of the current and future months that are not created yet.
-- Run once in the Supabase SQL Editor after migration 12.
--
-- The rent engine only creates a tenant's rent about 2 days before its due date, so early in the month the Overview
-- showed a small "expected" total. pending_count and pending_minor are the active tenants whose rent for the month is
-- still to come, with the amount from their current rent terms. Past months always return 0 here.

drop function public.rent_history_totals(uuid, date, uuid, text);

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
  upcoming_count bigint,
  not_verified_minor bigint,
  open_minor bigint,
  overdue_minor bigint,
  pending_count bigint,
  pending_minor bigint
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
    count(*) filter (where history.display_label = 'upcoming'),
    coalesce(sum(history.amount_minor) filter (where history.display_label = 'not_verified'), 0)::bigint,
    coalesce(sum(history.amount_minor) filter (where history.display_label in ('due', 'upcoming')), 0)::bigint,
    coalesce(sum(history.amount_minor) filter (where history.display_label = 'overdue'), 0)::bigint,
    (
      select count(*)
      from public.tenants tenant
      join public.workspaces workspace on workspace.id = tenant.workspace_id
      cross join lateral (
        select rent_terms.amount_minor, private.due_date_in_month(month_start, rent_terms.due_day) as due_date
        from public.tenant_rent_terms rent_terms
        where rent_terms.tenant_id = tenant.id
          and rent_terms.effective_from <= private.due_date_in_month(month_start, rent_terms.due_day)
        order by rent_terms.effective_from desc
        limit 1
      ) term
      where tenant.workspace_id = target_workspace_id
        and tenant.status = 'active'
        and month_start >= date_trunc('month', (now() at time zone workspace.timezone)::timestamp)::date
        and term.due_date >= tenant.move_in_date
        and (tenant.move_out_date is null or term.due_date < tenant.move_out_date)
        and not exists (
          select 1 from public.rent_dues existing
          where existing.tenant_id = tenant.id and existing.due_date = term.due_date
        )
        and (tenant_filter is null or tenant.id = tenant_filter)
        and (coalesce(trim(search_text), '') = '' or position(lower(trim(search_text)) in lower(tenant.full_name)) > 0)
    ),
    (
      select coalesce(sum(term.amount_minor), 0)::bigint
      from public.tenants tenant
      join public.workspaces workspace on workspace.id = tenant.workspace_id
      cross join lateral (
        select rent_terms.amount_minor, private.due_date_in_month(month_start, rent_terms.due_day) as due_date
        from public.tenant_rent_terms rent_terms
        where rent_terms.tenant_id = tenant.id
          and rent_terms.effective_from <= private.due_date_in_month(month_start, rent_terms.due_day)
        order by rent_terms.effective_from desc
        limit 1
      ) term
      where tenant.workspace_id = target_workspace_id
        and tenant.status = 'active'
        and month_start >= date_trunc('month', (now() at time zone workspace.timezone)::timestamp)::date
        and term.due_date >= tenant.move_in_date
        and (tenant.move_out_date is null or term.due_date < tenant.move_out_date)
        and not exists (
          select 1 from public.rent_dues existing
          where existing.tenant_id = tenant.id and existing.due_date = term.due_date
        )
        and (tenant_filter is null or tenant.id = tenant_filter)
        and (coalesce(trim(search_text), '') = '' or position(lower(trim(search_text)) in lower(tenant.full_name)) > 0)
    )
  from public.rent_history_v history
  where history.workspace_id = target_workspace_id
    and history.due_date >= month_start
    and history.due_date < (month_start + interval '1 month')::date
    and (tenant_filter is null or history.tenant_id = tenant_filter)
    and (coalesce(trim(search_text), '') = '' or position(lower(trim(search_text)) in lower(history.tenant_name)) > 0);
end;
$$;

revoke all on function public.rent_history_totals(uuid, date, uuid, text) from public, anon;
grant execute on function public.rent_history_totals(uuid, date, uuid, text) to authenticated;

-- The totals function runs as the signed-in user and calls this pure date helper, so it needs the grant.
grant execute on function private.due_date_in_month(date, integer) to authenticated;
