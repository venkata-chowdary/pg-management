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

## Navigation
Overview, Tenants, Payments, Rent history, Settings. Bottom bar on phone, shadcn Sidebar from 1120 px.

## Rules
Paid comes from a verified screenshot or the owner. Screenshots are deleted after reading and never shown. Mark as Paid needs one deliberate confirm. Due date and rental period are always separate. Reporting basis is stated. No rooms, beds, partial payments, late fees.

## Less text
A row has a title and at most one support line. A screen has no intro paragraph. A warning is one sentence. Do not repeat what the label or a badge already says. Longer explanations belong in Settings or in the dialog that needs them. Phone numbers appear in the tenant detail and search, not in list rows.

## Rows
Status badge sits on the right of the row on one line. Amount and status are never stacked. Extra flags (days late, Paused) go inline in the support line as small coloured text with an icon. Page actions that matter (Edit) are visible buttons in the top bar, not hidden in a three-dot menu.
