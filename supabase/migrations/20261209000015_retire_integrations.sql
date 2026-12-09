-- Migration 15: the per PG Wapio sessions are retired. Nothing reads this table any more.
-- It is renamed and locked instead of dropped, so the two old session rows stay available until the pilot is done.
-- To remove it for good: drop table public.integrations_retired;
alter table public.integrations rename to integrations_retired;
revoke all on public.integrations_retired from anon, authenticated;
comment on table public.integrations_retired is 'Retired by migration 15. Replaced by platform_senders. Drop after the pilot.';
