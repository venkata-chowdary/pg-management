# Prompt: Phase 3, Overview

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`. Use it only after Phase 2 (tenants) is approved: the Overview numbers must match the Tenants list filters.

Phase 2 already has its own prompt, `phase-2-tenants.md`. If you have not run it yet, run that first.

Before you paste:

1. Make sure the test workspace has at least 30 tenants in mixed states: some Paid, some Due, some Not verified, some overdue, some not yet due, one paused, one inactive. Use or extend `supabase/seed-test.sql`.
2. Keep the Supabase connection read-only. You apply migrations yourself in the SQL Editor.

---

Build Phase 3 of the PG rent dashboard: the Overview screen. Do only Phase 3. Stop when done and wait for my approval before Phase 4.

## Read first

1. `docs/IMPLEMENTATION_PLAN.md`: section 2, section 3 and Phase 3.
2. `docs/n8n-build-decisions.md`: the business rules table (grace period, Upcoming label, due day).
3. `docs/PG_Rent_Collection_Project_Brief.md`: section 8 Overview.
4. `design/design-system-rules.md`, including "Less text", and board `4-overview-screen` plus `2-components` (summary cards, status badges).
5. `supabase/migrations/` and the Phase 2 code in `dashboard/src`.

If a rule is unclear, ask me. Do not guess a metric definition.

## Metric definitions (must match exactly)

For a chosen period (default: the current calendar month in the workspace timezone, Asia/Kolkata):

- **Expected:** sum of `rent_dues.amount_minor` with `due_date` inside the period.
- **Collected:** the same dues with status `paid`.
- **Due:** unpaid and `not_verified` dues in the period whose due date has arrived. Shown in rupees.
- **Overdue:** a count of unpaid dues where today is later than `due_date + grace_days`. It is a flag, not a status.
- **Upcoming:** a display label for an unpaid due whose due date is still in the future. Upcoming dues are left out of the Overdue count and show with the Upcoming badge.
- Active tenant count, and the number of `not_verified` rent dues.

## Build list

1. **Migration** `supabase/migrations/20261208000006_overview.sql` (use the next free number): a `security definer` function `overview_metrics(period_start date, period_end date)` for the signed-in owner's workspace (check `private.can_access_workspace`), `set search_path = ''`, revoked from `anon`. Also a view or function for "Not verified" (top 3, ordered by newest) and "recent confirmations" (top 2 from `payment_confirmations`). Give me the SQL to run; do not apply it yourself.
2. **Overview page** at `/` inside the app shell, matching board 4 at 390 px:
   - Header: PG name and active tenant count, period picker, bell.
   - Four totals in a 2 by 2 grid: Expected, Collected, Due, Overdue. Label and amount only, as on the board.
   - Collected bar with "72% collected" and the basis line "Counted by due date".
   - "Needs your review" list (top 3) with status badge and amount, "All N" link to Payments.
   - "Recent confirmations" list (top 2) with Paid badge.
   - WhatsApp health row: connected or disconnected from `integrations.status`, and "Last sent 9:00 am" from the latest `reminder_events` row with status `sent`. A failed latest send shows a clear warning state.
3. **Period picker:** a shadcn Popover with Select, listing months. The basis line and every number change with it. Default is the current month.
4. **Tapping a total** opens Tenants with the matching filter (Overdue, Due, Paid). If the Phase 2 filter does not exist for one, tell me.
5. **Notifications bell:** a Sheet listing `notifications` newest first, unread dot on the bell, tap marks read. One short line per item.
6. **Payments tab badge** shows the count of submissions needing review.
7. **States:** loading (skeletons of the same size, never a zero), empty (no dues in this period), error with a Try again button.
8. **Desktop (1280 px):** four totals in one row, the two lists side by side. No new text.

## Checks (do these, report the results)

- Pick five periods. For each, run a hand count in SQL and show me that expected, collected, due and overdue match the screen.
- Compare the Overdue and Due numbers with the Tenants list filters. They must be identical.
- Run the reminders workflow against the test tenant. The "Last sent" line updates. Break the Wapio session and confirm the failed send shows the warning.
- Sign in as a second owner in a second workspace. They see only their own numbers. Extend `supabase/tests/` with a test for the new function.
- Compare the screen with board 4 at 390 and 1280 px using the built-in browser. List every difference.
- No hex colours in components. Amounts use `format.ts`. Every money action and touch target is 44 px or larger.

## Rules

- Follow `~/.claude/CLAUDE.md`: flat code, logic inline, no leading underscores, descriptive names.
- shadcn components from the CLI only. Status colours come from the `--status-*` variables.
- Money is whole minor units. Never floats.
- No rooms, beds, partial payments or late fees. Do not touch `n8n/` or `design/`.
- Do not run build, tsc or eslint after every change. Run `npm run dev` once and test in the browser.

## Done means

- The Overview matches the board and the hand counts, and is scoped to the owner's workspace.
- The three states work. The bell and the Payments badge work.
- A short note: what you added, what you could not check, any question. Update the Phase 3 row in `docs/IMPLEMENTATION_PLAN.md`.

Stop and wait for my review before Phase 4.
