-- Migration 11: rent_history_totals also returns the amount per status, for the coloured summary bar.
-- Run once in the Supabase SQL Editor after migration 10.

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
  overdue_minor bigint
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
    coalesce(sum(history.amount_minor) filter (where history.display_label = 'overdue'), 0)::bigint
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
