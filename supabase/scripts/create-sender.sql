-- Operator script: sets up, or swaps, the shared Vency WhatsApp sender used by every PG.
-- Run the whole file in the SQL Editor after editing the two values marked EDIT.
--
-- First time: creates the sender. Run supabase/scripts/create-workspace.sql after it.
-- After a ban or a lost session: pause first so owners are told and nothing is sent, then run this file with the
-- new session and number, then resume. Queued messages stay queued and go out after the resume.
--   select private.set_sender_status('<old session id>', 'paused');
--   (run this file)
--   select private.set_sender_status('<new session id>', 'active');

do $$
declare
  new_session_id text := 'PUT-THE-WAPIO-SESSION-ID-HERE';  -- EDIT: the Wapio session ID of the Vency number
  new_phone text := '91XXXXXXXXXX';                       -- EDIT: the Vency number, digits with country code, shown to owners
  existing_sender_id uuid;
begin
  if new_session_id like 'PUT-%' or new_phone like '%X%' then
    raise exception 'Edit the session ID and the phone number at the top of this file first';
  end if;

  select id into existing_sender_id from public.platform_senders order by created_at limit 1;

  if existing_sender_id is null then
    insert into public.platform_senders (provider, provider_session_id, phone, status)
    values ('wapio', new_session_id, new_phone, 'paused');
  else
    update public.platform_senders
    set provider_session_id = new_session_id, phone = new_phone, disconnected_since = null
    where id = existing_sender_id;
  end if;

  raise notice 'Sender saved as paused. Resume it with: select private.set_sender_status(''%'', ''active'');', new_session_id;
end
$$;
