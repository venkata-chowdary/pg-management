# Design system rules

Foundation: shadcn/ui. Theme in `tokens/globals.css`.

## Colour
Primary #3340C9 (pressed #232E9B, soft #E8EAFB). Ink #121826, muted #566074, border #E3E6EB, input border #8A93A5, background #F5F6F8.

## Rent status (Badge variants, always icon + word, one per row)
- Upcoming: calendar, #566074 on #FFFFFF with #CBD0D9 border
- Due: clock, #4A5366 on #ECEEF2
- Overdue: alert, #B3261E on #FCE6E3. Days late are small text under the name, never a second badge
- Not verified: eye, #8A5200 on #FCEFD3
- Paid: check, #0B6B42 on #E1F4EA
- Paused: outlined badge, not a status. Inactive: grey badge
- Full rules: docs/status-spec.md

## Type and shape
Plus Jakarta Sans, tabular numbers. 28/22/17/15/13/12. 4 px grid. --radius 12 px (cards 16, sheet top 24). Cards hairline, no shadow; overlays 0 8px 24px at 14% ink. Touch targets 44 px, money actions 48 px.

## Buttons
Source of truth: `dashboard/src/components/ui/button.tsx`. Radius 12 px (rounded-xl). 150 ms transitions on colour, border, shadow, filter and transform only, none under reduced motion. Press moves 1 px down.
- **default (primary):** primary with a faint same-hue gradient (12% lighter at the top), 1 px top highlight, soft blue lift shadow. Hover brightens, press sinks the shadow. One per screen.
- **outline:** white card surface, neutral hairline border, ink text, light shadow. Resting border is never blue and text is never blue; hover gives a soft blue border (see Hover and pressed).
- **soft:** pale primary fill with primary-dark text. For a repeated action inside list rows (Mark as Paid on the queue).
- **secondary:** grey fill with a 1 px top highlight. **ghost:** primary text, no fill, for Cancel and Go back.
- **destructive:** white with a red hairline and red text, opens a confirm. **danger:** solid red with the same depth as primary, only for the final confirm (Mark inactive).
- **Sizes (pick by the space, never override height in className):** `lg` 48 for page-level and money actions (full width on forms and cards); `default` 44 for dialogs, headers and toolbars; `compact` 36 for dense rows and tables, with an invisible tap area padded to 44; `row` is for the repeated row action (Mark as Paid): 48 and full width on phone, 36 and content-width from 640 px up; `icon` 44, `icon-lg` 48; `xs` and `sm` exist for tiny inline controls only and are not used for actions. All sizes use the 12 px radius token; text is 15 px except `compact`/`row` desktop at 14 px. Money actions stay 48 on phone.
- **Hover and pressed (all outline-style controls: outline buttons, unselected chips, search fields):** border turns soft blue (`primary/40`), fill `accent/50`, pressed `accent`. Destructive hover uses `destructive/60`. Never use `border-input` (dark grey) for hover or search fields; it is only for form inputs at rest.
- **No edge ring:** the fill runs under the 1.5 px border (`bg-origin-border bg-clip-border`), so filled buttons never show a pale outline on a white card.
- **Do not** set height, radius, border, background or text colour through className on a Button. Use a size or variant, or add one in `button.tsx`. Filter chips and tabs (Payments tabs, Tenants and Rent history filters) use `chipVariants({ selected })` from `button.tsx`: 36 px pill, 13 px semibold, selected = primary gradient, unselected = outline look. Never hand-write chip classes.
- Shadows exist only on buttons and overlays. Cards stay hairline.

## Motion
CSS only, no animation library. Tokens live in `globals.css`: `--motion-fast` 120 ms (hover, press), `--motion-base` 200 ms (enter), `--motion-chart` 600 ms (charts, count-up), one easing `--ease-out`. Animate only opacity, transform, colour and shadow.
- **Page:** `app/(app)/template.tsx` and `app/(flow)/template.tsx` fade the page up 6 px once per route change (`animate-enter`). Filter and search changes do not replay it.
- **Lists:** add `stagger` to a list container; rows fade up 30 ms apart, only the first 8 are delayed. Skeletons use `skeleton-shimmer`.
- **Charts and numbers:** `grow-x` (bars) and `grow-y` (columns) grow once; Overview tile amounts use `CountUp` (600 ms).
- **Press and loading:** buttons and chips scale to 0.97 on press. `Button loading` shows a spinner and disables the button; use it for every submit.
- **Loading buttons:** every button that starts async work uses `loading`; plain forms use `SubmitButton` (`components/submit-button.tsx`, reads the form status). Label stays, spinner goes in front, the button stays the same size.
- **Skeletons:** each data component exports its own `<Name>Skeleton` with the same card, padding and line heights as the real one (no layout jump), built from `Skeleton` (shimmer, border-grey base). Route `loading.tsx` files compose them. Never use a spinner alone for a page or card.
- **Reduced motion:** one global rule in `globals.css` cuts all animation and transition durations; `CountUp` jumps straight to the value. Never add motion that needs more than this to be safe.
- Never animate layout properties (height, width, top, left) or add motion to money figures other than the count-up.

## Hover and pressed backgrounds
Two levels only, both blue, only on devices that hover (touch never shows a stuck hover):
- **Surfaces** (list rows, tiles, quick actions, table rows, settings rows): `hover-row` = accent 40%, pressed accent 80%, keyboard focus accent.
- **Controls** (icon buttons, sidebar items, ghost buttons, menu items): `hover-control` / `hover:bg-accent` = accent, pressed accent mixed 12% primary.
- Outline buttons, unselected chips and search fields keep the border rule in Buttons. Never use `muted` or grey for hover; grey is for resting fills only.

## Cursor
One global rule in `globals.css` (Tailwind v4 resets buttons to the arrow): pointer on buttons, links, tabs, menu items, options, switches, checkboxes, `label[for]` and selects; text cursor on text inputs; `not-allowed` on disabled controls; `progress` on a button with `loading`. Menu and select items use `cursor-pointer`, never `cursor-default`. Do not add `cursor-pointer` per component.

## Navigation
Overview, Tenants, Payments, Rent history, Settings. Bottom bar on phone, shadcn Sidebar from 1120 px.

## Rules
Paid comes from a verified screenshot or the owner. Screenshots are deleted after reading and never shown. Mark as Paid needs one deliberate confirm. Due date and rental period are always separate. Reporting basis is stated. No rooms, beds, partial payments, late fees.

## Less text
A row has a title and at most one support line. A screen has no intro paragraph. A warning is one sentence. Do not repeat what the label or a badge already says. Longer explanations belong in Settings or in the dialog that needs them. Phone numbers appear in the tenant detail and search, not in list rows.

## Rows
Status badge sits on the right of the row on one line. Amount and status are never stacked. Extra flags (days late, Paused) go inline in the support line as small coloured text with an icon. Page actions that matter (Edit) are visible buttons in the top bar, not hidden in a three-dot menu.

## Public pages
`dashboard/src/app/(public)`: Home, About, Privacy, Terms. Same tokens, hairline cards, one primary button per section, at most one plain line under a heading. The product is PG Buddy, "by Vency"; Vency appears in the header, footer, About and legal pages. Add new public paths to `signedOutPaths` in `proxy.ts`. There is no contact form: every contact button opens WhatsApp through `whatsappLink` (`lib/support.ts`).

Home page: written for PG owners in simple English. Product pictures sit in `PhoneFrame`; files live in `public/landing/` (listed in `signedOutPaths`). The WhatsApp chat mock (`components/public/tenant-chat.tsx`) is the only place with chat colours outside the tokens. No invented numbers, testimonials or prices. The main button opens WhatsApp.

## Logo

House, rupee and a paid tick. Source: `design/logo/app-logo.svg` (rounded) and `app-logo-square.svg` (maskable and iOS). Colours come from the palette: background primary gradient (#4A57D4, #3340C9, #232E9B), white roof and rupee, #C7CCF5 walls, status-paid green (#0B6B42) tick with a white ring. Flat, no gloss. In the app use `BrandLogo` (`components/brand-logo.tsx`).
