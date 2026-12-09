create or replace function public.rent_history_trend(target_workspace_id uuid, end_month date, month_count integer default 6)
returns table(
  month_start date,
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
language sql
stable
set search_path to ''
as $$
  select
    months.month_start::date,
    totals.collected_minor,
    totals.expected_minor,
    totals.all_count,
    totals.paid_count,
    totals.not_verified_count,
    totals.due_count,
    totals.overdue_count,
    totals.upcoming_count,
    totals.not_verified_minor,
    totals.open_minor,
    totals.overdue_minor,
    totals.pending_count,
    totals.pending_minor
  from generate_series(
    (date_trunc('month', end_month) - make_interval(months => greatest(month_count, 1) - 1))::date,
    date_trunc('month', end_month)::date,
    interval '1 month'
  ) as months(month_start)
  cross join lateral public.rent_history_totals(target_workspace_id, months.month_start::date) as totals
  order by months.month_start;
$$;
