# Status spec

One set of words, used in the database, n8n, the dashboard, the design boards and the docs. If a word is not in this file, it is not a status.

## Rent due: what is stored

`rent_dues.status` has three values.

| Stored | Meaning |
|---|---|
| `unpaid` | Nothing paid yet |
| `not_verified` | The tenant sent a screenshot and it failed the check |
| `paid` | The check passed, or the owner marked it Paid by hand |

## Rent due: what the owner sees

One badge per row, worked out in one place (the database view). Nothing else decides it.

| Badge | When |
|---|---|
| Upcoming | `unpaid` and the due date has not arrived |
| Due | `unpaid` and today is the due date or inside the grace days |
| Overdue | `unpaid` and past the grace days |
| Not verified | `not_verified` |
| Paid | `paid` |

- Days late appear as small text under the name ("4 days late"), never as a second badge.
- Paused (reminders off) and Inactive (moved out) are tenant flags, not payment statuses.
- A tenant with no rent due yet shows no payment badge.

## How a screenshot is checked

The AI OCR workflow (built in a later phase) reads the screenshot and decides. A rent due becomes Paid automatically only when all three are true:
1. The amount read from the screenshot equals the rent due amount.
2. A payment reference was read.
3. That reference has not been used before in this workspace.

If any one fails, including a missing reference, the screenshot is Not verified.

Until that workflow exists, nothing sets Paid except the owner marking it by hand.

- Verified: the rent due becomes `paid`, and the tenant gets the "payment confirmed" message.
- Not verified: the tenant gets "We could not verify your payment. Please send a clearer screenshot." Up to 2 resends. After that the rent stays Not verified and the owner is notified in the dashboard.
- The screenshot image is deleted right after it is read. The dashboard never shows images.
- The owner sees only a one-line reason on a Not verified rent, for example "Read ₹7,000, rent is ₹8,500".
- The owner can still mark any rent Paid by hand, for cash or bank payments and stuck cases. It is recorded as "marked by owner".
- Reversing a Paid rent is not built yet (parked).

## Screenshot processing (internal, never shown as a status)

`payment_submissions.status` has three values: `received`, `verified`, `failed`. These never reuse the owner-facing words.

## Messages to the tenant after a screenshot

Three messages, each sent once, in this order:
1. **Right away, when the image arrives** (sent by the incoming-WhatsApp workflow): "We have received your payment screenshot and it is being checked."
2. **When the check passes** (the rent is Paid): the "payment confirmed" message.
3. **When the check fails** (the rent is Not verified): "We could not verify your payment. Please send a clearer screenshot." Up to 2 resends, then the owner is notified.

- While the check runs, the rent due stays `unpaid`. Only the screenshot (`payment_submissions.status = received`) is in progress. "Being checked" is a message, not a rent status.
- Reminders no longer add a "being checked" line. Their text is the same as before otherwise, and they stop once the rent is Paid.

## Words that no longer exist

Pending, Submitted, Under review, `under_review`, `submitted`, `pending`, `needs_resend`, `matched`, `closed`, `extracting`.
