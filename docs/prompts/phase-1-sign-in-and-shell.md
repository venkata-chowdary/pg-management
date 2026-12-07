# Prompt: Phase 1, sign in and app shell

Phase 1 is already built in `dashboard/` (see the Phase 1 row in the Phase log of `docs/IMPLEMENTATION_PLAN.md`). This prompt is for a fresh Claude Code session opened in `D:\Agency\pg management` to review it against the design and finish what was not checked. If you have not built Phase 1 yet, the same prompt builds it: the "Build list" is the full scope.

Before pasting, do these yourself (the app cannot, the Supabase connection is read-only):

1. Run `supabase/scripts/create-workspace.sql` in the Supabase SQL Editor with your own email and a test PG name.
2. Run `supabase/tests/isolation-phase-1.sql` and confirm it passes.
3. In Supabase, Auth, URL configuration, allow `http://localhost:3000/auth/confirm`.

---

Review and finish Phase 1 of the PG rent dashboard. Do only Phase 1. Stop when done and wait for my approval before Phase 2.

## Read first

1. `docs/IMPLEMENTATION_PLAN.md`: section 2, section 3 and Phase 1.
2. `design/design-system-rules.md`, including "Less text".
3. Design boards `design/boards/5a` to `5e` (sign in, error, forgot password, link sent, new password) and `3-patterns` (navigation).
4. `dashboard/src` as it stands today.

Ask me before changing anything if the code and the design disagree on something that is not obvious.

## Build list (check each one exists and works)

1. **Auth pages** in `src/app/(auth)`: `/login`, `/forgot-password`, `/reset-password`, and the route `/auth/confirm` that exchanges the email link for a session. Email and password only. No sign-up link anywhere.
2. **Copy** is exactly as on the boards: short, no intro paragraphs. Error text: "Email or password is wrong". Mismatch hint: "Passwords do not match". Reset link message: one sentence.
3. **Password field** has a show and hide toggle with an accessible label.
4. **Route protection** in `src/proxy.ts`: signed-out users go to `/login`, signed-in users visiting `/login` go to the Overview. Reset and confirm routes stay reachable.
5. **Workspace context:** after sign in, load the owner's membership and workspace. Show the PG name in the header. A user with no membership sees "No PG is linked to this account" with a Sign out button and nothing else.
6. **App shell** from the Patterns board:
   - Under 1120 px: bottom tab bar with Overview, Tenants, Payments, History, Settings. Active tab uses the primary colour. Tab height 56 px plus safe area.
   - From 1120 px: shadcn Sidebar with the same five items.
   - Header: PG name, bell, account menu with Sign out.
7. **Five empty tabs** that render a page title only. No placeholder copy.
8. **Operator script** `supabase/scripts/create-workspace.sql`: creates the workspace, links the owner, plan, subscription and integration row with the Wapio session id, in one run, safe to run twice.
9. **Isolation test** `supabase/tests/isolation-phase-1.sql`: two owners in two workspaces, each sees only their own workspace name.

## Check against the design (do these, do not assume)

- Open `/login` and the other auth pages at 390 px. Compare with boards 5a to 5e: spacing, field height 48 px, button 48 px, text sizes, no extra text.
- Open the shell at 390, 768 and 1280 px. Bottom bar below 1120 px, sidebar above. No horizontal scroll on phone.
- Search `src/components` and `src/app` for hex colours. There must be none.
- Tab through the login form: every control has a visible focus ring and a label.
- Take a screenshot of each page at 390 px and 1280 px with the built-in browser and list any difference from the boards.

## Rules

- Follow `~/.claude/CLAUDE.md`: flat code, logic inline, no leading underscores, descriptive names, no comments that restate code.
- shadcn components from the CLI only. Do not hand-build look-alikes.
- Never use the service-role key in the dashboard. Never put secrets in the repo.
- Do not start tenants, overview numbers or any later phase. Do not touch `n8n/`, `design/` or existing migrations.
- Do not run build, tsc or eslint after every change. Run `npm run dev` once and test in the browser.

## Done means

- You can sign in as the owner created by the script, see the PG name, and move between the five tabs on phone and desktop width.
- Signed-out visits to any app page redirect to `/login`. A user with no membership sees the "No PG is linked" screen.
- Forgot and reset password work end to end with the real email link.
- The isolation test passes.
- A short note listing what you changed, what you could not check, and any question. Update the Phase 1 row in `docs/IMPLEMENTATION_PLAN.md`.

Stop and wait for my review before Phase 2.
