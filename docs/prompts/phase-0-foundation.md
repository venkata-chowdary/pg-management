# Prompt: Phase 0, project foundation

Paste everything below the line into a new Claude Code session opened in `D:\Agency\pg management`.

---

Build Phase 0 of the PG rent dashboard. Do only Phase 0. Stop when it is done and wait for my approval before Phase 1.

## Read first, in this order

1. `docs/IMPLEMENTATION_PLAN.md`, section 2 (decisions), section 3 (checks) and Phase 0.
2. `docs/PG_Rent_Collection_Project_Brief.md`, sections 1 to 4, 8 and 19.
3. `design/design-system-rules.md` and `design/tokens/globals.css`.
4. `supabase/migrations/` (the schema the app will read).

If anything here is unclear or conflicts with those files, ask me before building. Do not guess.

## What to build

Create the app in `dashboard/` (Next.js App Router, TypeScript, Tailwind, npm).

1. **shadcn/ui is the foundation.** Run `shadcn init`, then add every component from the CLI, not by hand: button, badge, card, input, label, select, tabs, toggle-group, switch, alert, alert-dialog, sheet, table, sidebar, skeleton, sonner, avatar, progress, separator, dropdown-menu, popover, calendar, form. If the shadcn MCP server is not connected, use `npx shadcn@latest add`.
2. **Theme.** Replace the theme variables in `app/globals.css` with the contents of `design/tokens/globals.css`. Load Plus Jakarta Sans with `next/font` as `--font-jakarta`. Set `--radius` as in the token file. Components must read colours from variables. No hex codes inside components.
3. **Variants on the shadcn files** (edit the generated files, do not make new components):
   - Badge variants `pending`, `submitted`, `review`, `paid`, `overdue`, `paused`, `upcoming`, `inactive`. Each has an icon slot and uses the `--status-*` variables. Pending is clock, Submitted upload, Under review eye, Paid check, Overdue alert, Paused pause, Upcoming calendar (white with a grey border).
   - Button size `lg` at 48 px high, default size 40 px, and `destructive` as the outlined red style from the Components board.
   - Input and Select 48 px high, 12 px radius, 1.5 px border using `--input`, focus ring `--ring` with a 3 px soft halo.
   - Cards: 1 px border, no shadow. Sheet, AlertDialog, dropdown and Sonner toast get the overlay shadow.
4. **Supabase.** Install `@supabase/supabase-js` and `@supabase/ssr`. Add `src/lib/supabase-browser.ts` and `src/lib/supabase-server.ts`. Add `.env.example` with names only (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Never put the service-role key or any n8n or Wapio secret in the dashboard. Generate `src/lib/database.types.ts` from the schema (Supabase CLI or MCP).
5. **Formatting helpers** in `src/lib/format.ts`: rupees from minor units with lakh grouping and no decimals (`₹1,24,500`), short dates (`5 Jan`, year only when not this year), time (`11:42 am`), phone (`+91 98765 43210`), due-date and rental-period lines (period end is exclusive, shown as the day before the next period starts).
6. **Design check page** at `src/app/design-check/page.tsx`, available only when `NODE_ENV` is development. It shows every Badge variant, Button size and variant, fields (default, error, focus), a summary card, a tenant row, an Alert, an AlertDialog trigger, a Switch, a Progress bar and a Skeleton, laid out so I can hold it next to boards 1 and 2 in the design canvas.
7. **Supabase read check** on that page: a small server component that reads the count of rows from `subscription_plans` and shows it, or a clear message if it cannot connect.

## Rules

- Follow my global coding rules in `~/.claude/CLAUDE.md`: flat code, logic inline, no leading underscores, descriptive names, no comments that restate code, imports grouped without aliases.
- Do not build any real screen, login, navigation or feature. That starts in Phase 1.
- Do not touch `supabase/migrations/`, `n8n/` or `design/`.
- Do not run build, tsc or eslint after every change. Run `npm run dev` once at the end and open `/design-check`.
- No rooms, beds, partial payments or late fees anywhere.

## Done means

- `npm run dev` runs and `/design-check` renders with no console errors.
- Every Badge, Button, field and card matches the design boards at 390 px and 1280 px. Tell me anything that does not.
- No hex colours in `src/components` or `src/app` (a search proves it).
- The Supabase read check shows a number or a clear error.
- A short note at the end listing what you added, what you could not do, and any question for me.
- Then fill the Phase 0 row in the Phase log in `docs/IMPLEMENTATION_PLAN.md`.

Stop and wait for my review before Phase 1.
