# Phase 9 hardening results

Run on 8 Dec 2026 against the live Supabase project and the dashboard dev server (port 3001). Every database test ran in a transaction that was rolled back or aborted, so no data was left behind. "Not run" means it could not be run in this session, and is never a pass. Wapio-dependent checks are deferred by the owner and are listed at the end.

## Part A: tests and security

| Check | Result | Notes |
|---|---|---|
| Phase 4 intake test (`intake-phase-4.sql`, 9 checks) | Passed | Replay, unknown number, other workspace, moved-out tenant, help reply once a day, Paid rent, unknown session, worker-only |
| Phase 5 verification test (`verification-phase-5.sql`, 8 checks) | Passed | Exact amount, replay, wrong amount, no reference, reused reference, third failure notifies owner, other workspace |
| Phase 6 Mark as Paid test (`mark-as-paid-phase-6.sql`, 8 checks) | Passed | Double call, other workspace, cash and Not verified, claim once, retry 3 then notify, reminders skip Paid |
| Phase 7 history and alerts test (`history-notifications-phase-7.sql`, 8 checks) | Passed | Totals match a hand count, status amounts add up, one digest, retries |
| Rent engine (`rent-engine.sql`, new) | Passed | Day 29, 30, 31 in leap and normal February, April and January; each period ends where the next starts; rent change starting today versus tomorrow; move-out today versus tomorrow; joining on the last day of the previous month; generating twice creates nothing |
| Isolation, reads (all 19 tables and views) | Passed | A second owner sees 0 rows of another workspace in every table and view. `workflow_errors` refuses the read outright. `platform_operators` and `subscription_plans` are global by design |
| Isolation, anon and `n8n_worker` | Passed | Neither can select from any table or view in `public` |
| Isolation, update and delete attempts by a second owner | Passed | Run by the owner in the Supabase SQL Editor. It stopped on two false alarms only (the trigger functions `reject_history_changes` and `set_updated_at`, which any role may hold the default right to run but which only fire as triggers). No read, update, delete, anon or worker check failed. The script now exempts trigger functions; a clean re-run printing "All isolation checks passed" is still worth doing once |
| Functions: search path, `anon`, `public` | Passed | Every `security definer` function has an empty `search_path`. No function is runnable by `anon` except the two trigger functions `reject_history_changes` and `set_updated_at`, which only fire as triggers and touch nothing else |
| Functions: who can run what | Passed | `n8n_worker` runs only `private` worker functions and the scheduler helpers, no `public` function. Signed-in users run the 13 `public` functions plus the three helpers row-level security needs (`can_access_workspace`, `is_operator`, `rent_due_label`) |
| Row-level security on every table | Passed | All 16 tables have it on. The three views carry no policy and are not readable by `anon` or the worker |
| Supabase security advisor | 2 findings | (1) 10 `security definer` functions are runnable by signed-in users. Intended: they are the dashboard's write functions, and each checks ownership inside. (2) **Leaked password protection is off.** It is a setting in the Supabase dashboard (Authentication, Passwords). Recommend turning it on before the pilot |
| Supabase performance advisor | 3 findings, none urgent | 12 foreign keys without an index (info; worth adding for `message_log`, `payment_submissions`, `rent_dues` once volumes grow), 6 tables with two permissive read policies each (the operator policy plus the owner policy), 1 unused index (`payment_submissions_reference_idx`, expected until screenshots arrive) |
| Idempotency | Passed | Double Mark as Paid (phase 6, check 3), replayed webhook (phase 4, check 2), replayed verification (phase 5, check 2), rent dues generated twice (rent engine, check 6), claim-once for confirmations and overdue alerts (phases 6 and 7). Replayed reminder run is covered by the existing reminder claim; not re-run here |
| Secrets in the repository | Passed | No env file has ever been committed (`.env*` is ignored, `.env.example` is empty values). No token or key patterns in tracked files or history. The only match is the Wapio **session id** in `supabase/scripts/create-workspace.sql` and `supabase/seed-test.sql`: an identifier, not a credential, but it names the real session, so replace it with a placeholder before the repository is shared. Workflow exports hold credential names and ids only |
| Password reset email link | Parked | The email is sent and the link is accepted by Supabase, but the dashboard cannot use it (see Needs you). Not a pass |
| Dashboard: service-role key | Passed | Not referenced anywhere in `dashboard/src`. Only the anon key is used |
| Dashboard: every route needs a session | Passed | `src/proxy.ts` redirects every path except `/login`, `/forgot-password` and `/auth/confirm`. `/design-check` is outside the proxy but returns 404 unless `NODE_ENV` is `development` |
| Dashboard: server actions | Passed | All 7 write actions call a database function that checks the signed-in owner's workspace inside the function (`create_tenant`, `update_tenant`, `change_rent`, `deactivate_tenant`, `set_reminders_paused`, `mark_rent_due_paid`, `update_reminder_settings`), and `loadMoreTenantsAction` reads through row-level security |

## Part B: states, accessibility, design

| Check | Result | Notes |
|---|---|---|
| Every screen loads at 390, 768 and 1280 px | Passed | 12 screens by 3 widths, all HTTP 200, no horizontal overflow, no console errors |
| Contrast | Passed | Every text element on 9 screens meets 4.5:1 (3:1 for large text), computed from the rendered colours |
| Touch targets | 2 fixed, rest passed | "See all" on a tenant (20 px tall) and "Edit" (40 px) are now 44 px. Filter chips look 36 px but their hit area is extended to 44 px. Select inputs reported at 1x1 px are hidden form fields, not controls |
| Labels on controls | Passed | Every visible control has a label. The six unlabeled inputs on Reminders are the Selects' hidden form fields; the visible triggers are labelled "Reminder day 1", "From", "To" |
| Status never by colour alone | Passed on the screens viewed | Badges carry an icon and a word on Overview and Tenants |
| Words that no longer exist | Passed | None appear in dashboard text, workflows or migrations. `pending` appears only as a React variable name |
| Database time at 150 tenants and 1,022 rent dues | Passed | Rent history page 5 to 11 ms, history totals 8 to 16 ms, tenant list 32 ms, counts 38 ms |
| Page load time in the browser | Not run | Dev server only, which is not representative. Measure on a production build |
| Keyboard use and focus return of sheets and dialogs | Not run | Needs a manual pass |

### Brief section 16 states

| State | Where | Status |
|---|---|---|
| No tenants | Tenants, Overview | Built |
| No submissions | Payments ("No screenshots yet", "Nothing is waiting to be verified") | Built |
| No rent dues in the period | Overview, Rent history | Built |
| No search results | Tenants ("No tenant found") | Built |
| WhatsApp disconnected | Red banner, Settings, WhatsApp | Built. Nothing sets the status until the health check runs |
| Delivery failed | Notification "could not be sent" | Built |
| Processing failed | Notification from `workflow_failure` | Built |
| Unreadable image | Tenant gets "We could not read your screenshot. Please send it again." | Built in the intake workflow, not run |
| Duplicate reference | Not verified reason "This payment reference was already used" | Built |
| Payment confirmed | Paid badge, toast, "Marked Paid by you" line | Built |
| Tenant deactivated | Inactive filter and badge | Built |
| Plan limit reached | Add tenant screen | Built |
| Network error with retry | "Could not load ..." with Try again on Overview, Payments, Rent history, Settings | Built |

### Differences from board 4 (Overview), for your decision

The Overview has moved on from the board. None are bugs; each needs a yes or no.

- "Due" tile is now "To collect" (expected minus collected).
- Added a status legend under the collected bar and a "Last 6 months" chart.
- "Not verified" list is now "Needs your attention" and also lists overdue tenants.
- "Recent confirmations" is now "Recent payments"; added "Coming up".
- The WhatsApp health row ("WhatsApp connected, Last sent 9:00 am") is not on the Overview. Disconnection shows as a banner instead.
- The board shows a date range ("1 Jan to 31 Jan 2027"); the screen shows a month ("Dec 2026").

## Deferred (Wapio)

Live WhatsApp checks, running workflows E and F against Wapio, the Wapio session health check and "Check again", reading accuracy on real screenshots, redelivery behaviour, and the full rent cycle on the test number.

## Needs you

- Re-run `supabase/tests/isolation-all.sql` once in the SQL Editor (the trigger-function exemption is now in the script).
- Turn on leaked password protection in Supabase Auth.
- Import `n8n/workflows/confirmation-send-paid-message.json` into n8n.
- Parked by the owner: the reset email link. Cause found: Supabase's default email template sends a link our `/auth/confirm` page does not read, so the page treats it as expired. Fix when picked up: in Supabase, Authentication, Email Templates, Reset Password, point the link at `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`, set the Site URL and Redirect URLs to the real domain, and test signed out. Until then, a user who forgets their password cannot reset it from the app; reset it in the Supabase dashboard (Authentication, Users).
