create function private.can_access_workspace(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_operators where user_id = auth.uid())
    or exists (
      select 1 from public.memberships
      where workspace_id = target_workspace_id and user_id = auth.uid()
    );
$$;

create function private.is_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_operators where user_id = auth.uid());
$$;

revoke all on function private.can_access_workspace(uuid) from public;
revoke all on function private.is_operator() from public;
grant usage on schema private to authenticated;
grant execute on function private.can_access_workspace(uuid) to authenticated;
grant execute on function private.is_operator() to authenticated;

revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

alter table public.workspaces enable row level security;
alter table public.platform_operators enable row level security;
alter table public.memberships enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.integrations enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_rent_terms enable row level security;
alter table public.rent_dues enable row level security;
alter table public.message_log enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.payment_confirmations enable row level security;
alter table public.reminder_events enable row level security;
alter table public.notifications enable row level security;
alter table public.workflow_errors enable row level security;
alter table public.audit_events enable row level security;

create policy workspaces_read on public.workspaces for select to authenticated
  using ((select private.can_access_workspace(id)));
create policy workspaces_owner_update on public.workspaces for update to authenticated
  using ((select private.can_access_workspace(id))) with check ((select private.can_access_workspace(id)));
create policy workspaces_operator_write on public.workspaces for all to authenticated
  using ((select private.is_operator())) with check ((select private.is_operator()));

create policy platform_operators_operator_only on public.platform_operators for all to authenticated
  using ((select private.is_operator())) with check ((select private.is_operator()));

create policy subscription_plans_read on public.subscription_plans for select to authenticated using (true);
create policy subscription_plans_operator_write on public.subscription_plans for all to authenticated
  using ((select private.is_operator())) with check ((select private.is_operator()));

create policy workflow_errors_operator_read on public.workflow_errors for select to authenticated
  using ((select private.is_operator()));

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'memberships', 'subscriptions', 'integrations', 'tenants', 'tenant_rent_terms', 'rent_dues',
    'message_log', 'payment_submissions', 'payment_confirmations', 'reminder_events', 'notifications', 'audit_events'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.can_access_workspace(workspace_id)))',
      table_name || '_read', table_name
    );
  end loop;

  foreach table_name in array array['memberships', 'subscriptions', 'integrations'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select private.is_operator())) with check ((select private.is_operator()))',
      table_name || '_operator_write', table_name
    );
  end loop;

  foreach table_name in array array['tenants', 'tenant_rent_terms'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select private.can_access_workspace(workspace_id))) with check ((select private.can_access_workspace(workspace_id)))',
      table_name || '_owner_write', table_name
    );
  end loop;

  create policy notifications_owner_mark_read on public.notifications for update to authenticated
    using ((select private.can_access_workspace(workspace_id))) with check ((select private.can_access_workspace(workspace_id)));
end;
$$;

create function private.reject_history_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'rows in % cannot be changed or deleted', tg_table_name;
end;
$$;

create trigger audit_events_immutable before update or delete on public.audit_events
  for each row execute function private.reject_history_changes();
create trigger payment_confirmations_immutable before update or delete on public.payment_confirmations
  for each row execute function private.reject_history_changes();
