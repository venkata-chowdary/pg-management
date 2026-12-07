# Prompt: Phase 2, tenants

Paste everything below the line into a Claude Code session opened in `D:\Agency\pg management`.

Before you paste it, finish the Phase 1 checks yourself (the app cannot do these, because the Supabase connection is read-only):

1. Run `supabase/scripts/create-workspace.sql` in the Supabase SQL Editor, with your own email and a test PG name.
2. Run `supabase/tests/isolation-phase-1.sql` and confirm it passes.
3. Sign in at `/login` as that owner, see the PG name, and move between the five tabs. Open the app at 390 px and at 1280 px.
4. In Supabase, Auth, URL configuration, allow the redirect `http://localhost:3000/auth/confirm` so password reset works.

---

Build Phase 2 of the PG rent dashboard: Tenants. Do only Phase 2. Stop when it is done and wait for my approval before Phase 3.

## Read first, in this order

1. `docs/IMPLEMENTATION_PLAN.md`: section 2 (decisions), section 3 (checks), section 6 (rules) and Phase 2.
2. `docs/n8n-build-decisions.md`: the business rules table. The due day is the joining day, month-end dates clamp to the last day, rental period end is exclusive, the first rent due is the move-in date and gets no reminder.
3. `docs/PG_Rent_Collection_Project_Brief.md`: sections 4, 5, 8 and 19.
4. `supabase/migrations/` all three files, especially `tenants`, `tenant_rent_terms`, `rent_dues`, `audit_events`, the RLS policies and `private.generate_rent_dues`.
5. `design/design-system-rules.md`, including "Less text".
6. The design boards, open next to the app while you build: `design/boards/6a-tenants-list`, `6b-tenant-list-states`, `7-add-tenant`, `8a-tenant-detail`, `8b-change-rent-and-mark-inactive`, plus `2-components` for the parts.

If anything is unclear or conflicts, ask me before building. Do not guess business rules.

## 1. Database: migration 4

Create `supabase/migrations/20261208000004_tenant_functions.sql`. Do not apply it. The Supabase connection is read-only, so tell me when it is ready and I will run it in the SQL Editor. Never edit migrations 1 to 3.

- All owner writes go through functions in `public`, each `security definer`, `set search_path = ''`, checking `private.can_access_workspace(workspace_id)`, writing one `audit_events` row, with execute revoked from `public` and `anon` and granted to `authenticated`:
  - `create_tenant(workspace_id, full_name, phone, monthly_rent_minor, move_in_date, note)`: normalises the phone to digits with country code 91, rejects a phone already used by an active tenant in the workspace, checks the plan's active tenant limit and refuses at the limit with a clear error (no silent upgrade), inserts the tenant and the first `tenant_rent_terms` row with `due_day` = day of the move-in date and `effective_from` = move-in date. Do not create rent dues here. The daily n8n workflow does that.
  - `update_tenant(tenant_id, full_name, phone, note)`.
  - `change_rent(tenant_id, amount_minor, effective_from)`: adds a rent term. Never edits or deletes older terms or rent dues. Rejects an effective date in the past.
  - `set_reminders_paused(tenant_id, paused)`.
  - `deactivate_tenant(tenant_id, move_out_date)`: sets inactive and the move-out date, keeps all history, leaves existing rent dues untouched. Check how `generate_rent_dues` and the reminder functions treat inactive tenants and tell me if they do not already skip them.
- Remove the direct owner write policies `tenants_owner_write` and `tenant_rent_terms_owner_write`. Keep read policies.
- Read view `public.tenant_list_v` with `security_invoker = true`: tenant id, workspace id, name, phone, active, reminders paused, move-in date, current rent (the term in force today), due day, current rent due (due date, period start, period end, amount, status), a display label that is `upcoming` for a pending rent due whose due date is still in the future, an `overdue_days` number (today minus due date minus the workspace grace days, only for unpaid rent dues, else null), and a sort rank: under review, submitted, overdue, pending, upcoming, paid, then inactive.
- A function `tenant_counts(workspace_id)` returning counts for the filter chips: all active, overdue, under review, submitted, pending (includes upcoming), paid, paused, inactive, and the plan's active tenant limit.
- Write `supabase/tests/isolation-phase-2.sql`: a second workspace and owner cannot read or change the first one's tenants through the view or any function, the limit is enforced, a duplicate phone is rejected, and a rent change leaves old terms and rent dues unchanged.
- Write `supabase/scripts/seed-150-tenants.sql` for the test workspace only: 150 realistic Indian tenants with varied rents (₹6,000 to ₹14,000), due days 1 to 31 (include 29, 30 and 31), a mix of statuses, three paused, six inactive, one with a rent change, and rent dues created the same way the real workflow would. Keep it re-runnable.

## 2. Dashboard

Work in `dashboard/`. Use the existing shadcn components, Badge variants, Button `lg`, `lib/format.ts` and the app shell. Add new shadcn components only through the CLI. Call database functions with `supabase.rpc` from server actions. Validate on the server and in the form. Show database errors as plain sentences next to the field or in a toast.

- **Tenants list** (`/tenants`, board 6a): header with counts and an Add tenant button, search by name or phone (debounced, server side), filter chips with counts (All, Overdue, Under review, Submitted, Pending, Paid, plus Paused and Inactive), rows grouped by status in the urgency order, 30 rows per page with a Load more button, status badges with Overdue and Paused shown beside the status, Upcoming as its own neutral label. Rows have a title and at most one support line, no phone number.
- **States** (board 6b): no tenants yet, search with no results, loading skeleton of the same row height, plan limit reached with Add tenant disabled and the reason shown.
- **Add and Edit tenant** (`/tenants/new`, `/tenants/[id]/edit`, board 7): full name, WhatsApp number with a fixed +91, monthly rent, move-in date (calendar popover), optional note. Show the derived line "Rent due on the 20th each month. Next due 20 Jan · period 20 Jan to 19 Feb" live as the date changes, using the clamp and exclusive end rules. Show "149 of 200 tenants after saving". Edit hides move-in date and rent (those change through Change rent).
- **Tenant detail** (`/tenants/[id]`, boards 8a and 8b): contact, current rent due with due date and rental period as two separate lines, status badge, the "Screenshot received. Not confirmed yet." line only when a submission exists (none yet, so leave the hook), reminders switch with the next reminder time, rent card with Change rent, rent history, activity from `audit_events`, Mark inactive. Change rent and Mark inactive open as a bottom Sheet on phone and a Dialog from 768 px, with the exact short wording from board 8b. Do not build Mark as Paid or Open screenshot yet. Leave them out, not disabled.
- Plan usage: the "148 of 200" figures come from `tenant_counts`.

## Rules

- Follow my global coding rules in `~/.claude/CLAUDE.md`.
- Colours only from theme variables. No hex in components.
- Follow "Less text": no intro paragraphs, one support line per row, one-sentence warnings.
- Owners never edit status. Statuses come from the database.
- No rooms, beds, partial payments, late fees or tenant login.
- Money is minor units in the database. Convert only at the edges with `lib/format.ts`.
- Do not touch `n8n/`, `design/` or migrations 1 to 3.
- Do not run build, tsc or eslint after every change. Run `npm run dev` once at the end.

## Checks before you say it is done

1. **Design:** open each screen at 390 px, 768 px and 1280 px next to its board. No horizontal scroll on phone. Touch targets 44 px, Add and money actions 48 px. List anything that differs.
2. **Workflow** (I will run these in n8n after you finish, so write the steps in your note): add a tenant whose due date is 2 days away, run "Rent Dues - Create Upcoming" and confirm one rent due, run it again and confirm none added. Pause the tenant and confirm "Rent Reminders - Send" skips them.
3. **Isolation:** `isolation-phase-2.sql` written and ready for me to run.
4. Search proves there is no hex colour in `src/components` or `src/app`.
5. With the 150 tenant seed loaded, the list opens fast and search and filters respond quickly. Tell me what you measured, or that you could not.

## Finish

Write a short note: what you built, what you could not run (migration, scripts, SQL tests), anything that differs from the boards, and questions for me. Fill the Phase 2 row in the Phase log in `docs/IMPLEMENTATION_PLAN.md`. Stop and wait for my review before Phase 3.
