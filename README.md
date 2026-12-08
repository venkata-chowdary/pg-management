# PG Rent Collection Automation

WhatsApp-first rent collection for PG and hostel owners in India. Owners use a mobile-first web dashboard; tenants use WhatsApp only.

## Layout

| Path | What it holds |
|---|---|
| `docs/IMPLEMENTATION_PLAN.md` | Phase by phase build plan for the dashboard, with design and n8n checks |
| `docs/PG_Rent_Collection_Project_Brief.md` | Product brief: scope, rules, screens, milestones. Source of truth |
| `docs/n8n-build-decisions.md` | Decisions made while planning the n8n workflows, and open items |
| `supabase/migrations/` | Database schema, row-level security and scheduling functions (applied) |
| `supabase/seed-test.sql` | Re-runnable test tenant for the reminder tests |
| `n8n/workflows/` | Exported n8n workflows: rent due creation and reminders |
| `n8n/README.md` | What each workflow does and how to import it |
| `design/boards/` | Design boards, numbered in reading order |
| `design/tokens/globals.css` | shadcn/ui theme variables plus rent status colours |
| `design/design-system-rules.md` | Rules in plain text |

Published canvas: https://claude.ai/artifact/An2CBUEWYypsTUK9sWwAaN

## Design foundation

shadcn/ui is the component foundation. Components come from the shadcn CLI and are restyled through `globals.css`; rent statuses are added as Badge variants and 48 px as a Button size. Nothing is hand-built that shadcn can provide. The bottom tab bar is the one composed part (shadcn has none).

## Boards

1. `1-foundations`: shadcn usage, theme variables, rent statuses, type, space, icons, formats
2. `2-components`: each part with the shadcn component it comes from
3. `3-patterns`: navigation, responsive rules, scale, brief rules, screens and states
4. `4-overview-screen`: Overview at 390 px
5. `5a` to `5e`: Sign in, sign in error, forgot password, reset link sent, set new password (Phase 1)
6. `6a`, `6b`: Tenants list and its states: empty, no results, loading, plan limit (Phase 2)
7. `7-add-tenant`, `8a`, `8b`: Add tenant, Tenant detail, Change rent and Mark inactive (Phase 2)
8. `9a`, `9b`: Payments queue and its states (Phases 4 and 5)
9. `10a` to `10c`: Submission detail, needs-a-check variant, image viewer, Mark as Paid confirm and result (Phases 5 and 6)
10. `11a` to `11e`: Rent history (phone, desktop table, states) and Notifications (sheet, states) (Phase 7)
11. `12a` to `12f`: Settings, Reminders, WhatsApp connection and its states, plan limit, desktop (Phase 8)

## Statuses (from the brief)

Upcoming, Due, Overdue, Not verified, Paid (see `docs/status-spec.md`).
