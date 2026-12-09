-- Operator script: creates one PG workspace for an existing owner login.
-- 1. In Supabase, go to Authentication > Users and add the owner (email and a first password).
-- 2. Edit the values marked EDIT below.
-- 3. Run the whole file in the SQL Editor. It stops with an error and changes nothing if anything is wrong.
-- Safe to run twice: an existing workspace with the same slug is reused and nothing is added twice.

do $$
declare
  owner_email text := 'chowdaryimmanni@gmail.com';              -- EDIT: the email of the owner login created in step 1
  pg_name text := 'Sunrise Boys PG';                          -- EDIT: shown in the dashboard header
  pg_slug text := 'sunrise-boys-pg';                          -- EDIT: lowercase letters, numbers and hyphens, must be unique
  plan_key text := 'test';                              -- EDIT: key from subscription_plans (select key, name from public.subscription_plans)
  display_name_text text := null;                       -- EDIT (optional): the PG name shown on the first line of WhatsApp messages. Empty uses pg_name
  signature_text text := null;                          -- EDIT (optional): the last line of WhatsApp messages. Empty uses a dash and the PG name
  subscription_months integer := 12;                    -- EDIT: how long the subscription runs

  owner_user_id uuid;
  chosen_plan_id uuid;
  new_workspace_id uuid;
begin
  select id into owner_user_id from auth.users where lower(email) = lower(owner_email);
  if owner_user_id is null then
    raise exception 'No login found for %. Add the user under Authentication > Users first', owner_email;
  end if;

  select id into chosen_plan_id from public.subscription_plans where key = plan_key;
  if chosen_plan_id is null then
    raise exception 'No plan with key %. Check public.subscription_plans', plan_key;
  end if;

  select id into new_workspace_id from public.workspaces where slug = pg_slug;

  if new_workspace_id is null then
    if not exists (select 1 from public.platform_senders) then
      raise exception 'No shared WhatsApp sender yet. Run supabase/scripts/create-sender.sql first';
    end if;

    insert into public.workspaces (name, slug, display_name, signature, sender_id)
    values (pg_name, pg_slug, display_name_text, signature_text, (select id from public.platform_senders order by created_at limit 1))
    returning id into new_workspace_id;

    insert into public.audit_events (workspace_id, actor_kind, action, entity_type, entity_id, details)
    values (new_workspace_id, 'system', 'workspace_created', 'workspace', new_workspace_id,
            jsonb_build_object('owner_email', owner_email, 'plan_key', plan_key));
  end if;

  insert into public.memberships (workspace_id, user_id, role)
  select new_workspace_id, owner_user_id, 'owner'
  where not exists (
    select 1 from public.memberships where workspace_id = new_workspace_id and user_id = owner_user_id
  );

  insert into public.subscriptions (workspace_id, plan_id, status, expires_at)
  select new_workspace_id, chosen_plan_id, 'active', now() + make_interval(months => subscription_months)
  where not exists (select 1 from public.subscriptions where workspace_id = new_workspace_id);

  raise notice 'Workspace ready: % (%) for %', pg_name, new_workspace_id, owner_email;
end
$$;
