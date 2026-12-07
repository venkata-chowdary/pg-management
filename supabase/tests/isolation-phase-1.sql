-- Phase 1 isolation test. Two owners in two workspaces must each see only their own workspace and membership.
-- Needs two existing owner logins (Authentication > Users) that are not platform operators.
-- Everything is rolled back at the end, so no data is left behind. A failed check stops with an error.

begin;

do $$
declare
  owner_a_email text := 'owner-a@example.com';  -- EDIT: first test owner
  owner_b_email text := 'owner-b@example.com';  -- EDIT: second test owner

  owner_a_id uuid;
  owner_b_id uuid;
  workspace_a_id uuid;
  workspace_b_id uuid;
  visible_names text[];
  visible_membership_count integer;
begin
  select id into owner_a_id from auth.users where lower(email) = lower(owner_a_email);
  select id into owner_b_id from auth.users where lower(email) = lower(owner_b_email);
  if owner_a_id is null or owner_b_id is null then
    raise exception 'Both test owners must exist under Authentication > Users';
  end if;
  if exists (select 1 from public.platform_operators where user_id in (owner_a_id, owner_b_id)) then
    raise exception 'Test owners must not be platform operators';
  end if;

  insert into public.workspaces (name, slug) values ('Isolation Test PG A', 'isolation-test-a') returning id into workspace_a_id;
  insert into public.workspaces (name, slug) values ('Isolation Test PG B', 'isolation-test-b') returning id into workspace_b_id;
  insert into public.memberships (workspace_id, user_id, role) values (workspace_a_id, owner_a_id, 'owner');
  insert into public.memberships (workspace_id, user_id, role) values (workspace_b_id, owner_b_id, 'owner');

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select array_agg(name order by name) into visible_names from public.workspaces;
  select count(*) into visible_membership_count from public.memberships;
  reset role;
  if visible_names is distinct from array['Isolation Test PG A'] then
    raise exception 'Owner A sees the wrong workspaces: %', visible_names;
  end if;
  if visible_membership_count <> 1 then
    raise exception 'Owner A sees % memberships, expected 1', visible_membership_count;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select array_agg(name order by name) into visible_names from public.workspaces;
  select count(*) into visible_membership_count from public.memberships;
  reset role;
  if visible_names is distinct from array['Isolation Test PG B'] then
    raise exception 'Owner B sees the wrong workspaces: %', visible_names;
  end if;
  if visible_membership_count <> 1 then
    raise exception 'Owner B sees % memberships, expected 1', visible_membership_count;
  end if;

  raise notice 'Isolation test passed: each owner sees only their own workspace';
end
$$;

rollback;
