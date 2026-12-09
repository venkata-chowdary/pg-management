# Dashboard

The owner dashboard for PG Buddy. Next.js 16 (App Router), React 19, Tailwind 4, shadcn/ui, Supabase (`@supabase/ssr`).

This Next.js version has breaking changes from older releases. Check `node_modules/next/dist/docs/` before using an API you are not sure of (see `AGENTS.md`).

## Run

```bash
npm install
cp .env.example .env.local   # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
npm run build && npm start   # production build
npm run lint
```

## Structure

| Path | What it holds |
|---|---|
| `src/app/(auth)/` | Sign in, forgot password, reset password, and their server actions |
| `src/app/(app)/` | Main shell with sidebar or bottom tab bar: Overview, Tenants, Payments, Rent history, Settings |
| `src/app/(flow)/` | Full-screen flows: add or edit tenant, tenant detail, payment detail, settings pages (messages, reminders, WhatsApp) |
| `src/app/auth/confirm/` | Email link handler for password reset |
| `src/app/*-actions.ts` | Server actions for payments, settings and tenants. They call database functions |
| `src/proxy.ts` | Refreshes the session and sends signed-out visitors to `/login` |
| `src/components/` | Feature components by area (overview, tenants, payments, history, settings, notifications) |
| `src/components/ui/` | shadcn/ui components. Add new ones with the shadcn CLI |
| `src/lib/` | Data loading and formatting: rent status, rent dates, tenant lists, history, settings, Supabase clients, generated `database.types.ts` |

## Notes

- Row-level security isolates each PG's data. Pages read through the signed-in user's session; there is no service-role key in this app.
- Rent status is worked out once, in the database view. The dashboard only displays it (`docs/status-spec.md`).
- Theme variables and rent status colours come from `../design/tokens/globals.css`.
