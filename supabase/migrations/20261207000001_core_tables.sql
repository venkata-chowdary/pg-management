create schema if not exists private;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  timezone text not null default 'Asia/Kolkata',
  owner_phone text check (owner_phone ~ '^[0-9]{10,15}$'),
  payment_instructions text,
  grace_days smallint not null default 3 check (grace_days between 0 and 30),
  reminder_offsets smallint[] not null default '{-1,0,2,4}',
  send_window_start time not null default '09:00',
  send_window_end time not null default '20:00',
  unclear_retry_limit smallint not null default 2 check (unclear_retry_limit between 0 and 5),
  status text not null default 'active' check (status in ('active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_operators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner')),
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  active_tenant_limit integer not null check (active_tenant_limit > 0),
  monthly_price_minor bigint check (monthly_price_minor >= 0),
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id),
  status text not null default 'active' check (status in ('active', 'expired', 'suspended')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null default 'wapio' check (provider in ('wapio')),
  provider_session_id text not null,
  status text not null default 'pending' check (status in ('pending', 'connected', 'disconnected')),
  last_health_check_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_session_id)
);
create index integrations_workspace_id_idx on public.integrations (workspace_id);

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  full_name text not null,
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  whatsapp_jid text,
  lid_jid text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  move_in_date date not null,
  move_out_date date,
  reminders_paused boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  check (move_out_date is null or move_out_date >= move_in_date)
);
create unique index tenants_active_phone_idx on public.tenants (workspace_id, phone) where status = 'active';
create index tenants_workspace_status_idx on public.tenants (workspace_id, status);

create table public.tenant_rent_terms (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  tenant_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  due_day smallint not null check (due_day between 1 and 31),
  effective_from date not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, effective_from),
  foreign key (workspace_id, tenant_id) references public.tenants (workspace_id, id) on delete cascade
);

create table public.rent_dues (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  tenant_id uuid not null,
  due_date date not null,
  period_start date not null,
  period_end date not null,
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'pending' check (status in ('pending', 'submitted', 'under_review', 'paid')),
  grace_alert_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, period_start),
  unique (workspace_id, id),
  check (period_end > period_start),
  foreign key (workspace_id, tenant_id) references public.tenants (workspace_id, id) on delete cascade
);
create index rent_dues_workspace_status_due_idx on public.rent_dues (workspace_id, status, due_date);

create table public.message_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  tenant_id uuid,
  direction text not null check (direction in ('in', 'out')),
  kind text not null,
  body text,
  provider_message_id text,
  delivery_status text not null default 'received' check (delivery_status in ('received', 'queued', 'sent', 'delivered', 'failed', 'ignored')),
  created_at timestamptz not null default now(),
  unique (workspace_id, direction, provider_message_id),
  foreign key (workspace_id, tenant_id) references public.tenants (workspace_id, id) on delete set null (tenant_id)
);
create index message_log_workspace_created_idx on public.message_log (workspace_id, created_at desc);

create table public.payment_submissions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  tenant_id uuid not null,
  rent_due_id uuid,
  provider_message_id text not null,
  storage_path text,
  status text not null default 'received' check (status in ('received', 'extracting', 'needs_resend', 'matched', 'under_review', 'closed')),
  resend_count smallint not null default 0,
  extracted_amount_minor bigint,
  extracted_reference text,
  extracted_paid_at timestamptz,
  extracted_payer_app text,
  extraction_confidence numeric(4, 3),
  extraction_raw jsonb,
  extraction_error text,
  duplicate_of_submission_id uuid,
  review_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider_message_id),
  unique (workspace_id, id),
  foreign key (workspace_id, tenant_id) references public.tenants (workspace_id, id) on delete cascade,
  foreign key (workspace_id, rent_due_id) references public.rent_dues (workspace_id, id) on delete set null (rent_due_id),
  foreign key (workspace_id, duplicate_of_submission_id) references public.payment_submissions (workspace_id, id) on delete set null (duplicate_of_submission_id)
);
create index payment_submissions_review_idx on public.payment_submissions (workspace_id, status, created_at desc);
create index payment_submissions_reference_idx on public.payment_submissions (workspace_id, extracted_reference) where extracted_reference is not null;

create table public.payment_confirmations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  rent_due_id uuid not null unique,
  submission_id uuid,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null check (method in ('owner_manual', 'trusted_source')),
  source_reference text,
  confirmed_by uuid references auth.users (id),
  confirmed_at timestamptz not null default now(),
  foreign key (workspace_id, rent_due_id) references public.rent_dues (workspace_id, id) on delete cascade,
  foreign key (workspace_id, submission_id) references public.payment_submissions (workspace_id, id) on delete set null (submission_id),
  check (method <> 'owner_manual' or confirmed_by is not null)
);

create table public.reminder_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  rent_due_id uuid not null,
  slot_key text not null,
  kind text not null check (kind in ('upcoming', 'due_today', 'overdue')),
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0,
  provider_message_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rent_due_id, slot_key),
  foreign key (workspace_id, rent_due_id) references public.rent_dues (workspace_id, id) on delete cascade
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('review_needed', 'grace_period_passed', 'payment_confirmed', 'whatsapp_disconnected', 'workflow_failure')),
  body text not null,
  dedupe_key text not null,
  related_tenant_id uuid,
  related_rent_due_id uuid,
  related_submission_id uuid,
  whatsapp_status text not null default 'pending' check (whatsapp_status in ('pending', 'sent', 'failed', 'not_needed')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, dedupe_key)
);
create index notifications_workspace_created_idx on public.notifications (workspace_id, created_at desc);

create table public.workflow_errors (
  id bigint generated always as identity primary key,
  workspace_id uuid,
  workflow_name text not null,
  execution_id text,
  node_name text,
  message text not null,
  created_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null,
  actor_user_id uuid,
  actor_kind text not null check (actor_kind in ('owner', 'system', 'workflow')),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_workspace_created_idx on public.audit_events (workspace_id, created_at desc);

create trigger workspaces_set_updated_at before update on public.workspaces for each row execute function private.set_updated_at();
create trigger subscriptions_set_updated_at before update on public.subscriptions for each row execute function private.set_updated_at();
create trigger integrations_set_updated_at before update on public.integrations for each row execute function private.set_updated_at();
create trigger tenants_set_updated_at before update on public.tenants for each row execute function private.set_updated_at();
create trigger rent_dues_set_updated_at before update on public.rent_dues for each row execute function private.set_updated_at();
create trigger payment_submissions_set_updated_at before update on public.payment_submissions for each row execute function private.set_updated_at();
create trigger reminder_events_set_updated_at before update on public.reminder_events for each row execute function private.set_updated_at();
