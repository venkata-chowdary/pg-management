# PG Rent Collection Automation --- End-to-End Project Brief

**Purpose:** Product requirements and implementation handoff for the
PG/hostel rent collection SaaS. This document is intended to be attached
to Claude Design and shared with developers/automation builders.

**Visual design instruction:** Create the UI in Claude Design using the
visual references attached to that project. Those references are the
source of truth for brand style, colors, typography, spacing,
components, and visual personality. This brief defines product behavior
and screen requirements; it does not prescribe a new visual theme.

**Product status:** Core product direction is established. Open
decisions are listed in Section 18.

## 1. Product summary

A WhatsApp-first rent collection system for PG and hostel owners in
India. The owner manages tenants and rent collection through a
mobile-first web dashboard. Tenants use WhatsApp only---no tenant app,
portal, or login.

The system creates rent dues for each tenant's individual due
date, sends scheduled reminders, receives payment screenshots, extracts
visible details, and organizes submissions for owner review. A payment
is marked **Paid** only after a trusted transaction source confirms
receipt or the owner manually verifies the money arrived.

Initial pilot: one PG with approximately 130--180 tenants. Commercial
goal: sell to multiple independent PG owners. Build account-scoped data
isolation from day one.

**Core promise:** Reduce manual rent collection and WhatsApp follow-ups
without forcing tenants to learn a new app.

## 2. Product principles

1.  WhatsApp is the tenant interface; the web dashboard is the owner's
    interface.
2.  Keep the owner's daily workflow simple: who owes rent, who submitted
    proof, what needs review, and what is confirmed.
3.  A screenshot is not proof that funds reached the owner's account.
4.  Automate reminders and administration, but keep payment confirmation
    reliable.
5.  Preserve historical rent amounts and payment records.
6.  Do not silently upgrade subscriptions or add surprise charges.
7.  Build the focused rent-collection MVP; avoid unrelated PG-management
    features.
8.  PostgreSQL/database is the source of truth. n8n is an automation
    layer, not the database.
9.  Design for individual due dates, duplicate events, unclear
    screenshots, and provider failures.

## 3. Users

### PG owner

The only dashboard user role in the MVP. The owner can sign in, manage
tenants, set rent and due dates, review submissions, confirm payments,
pause/resume reminders, configure reminder timing, inspect history, and
see subscription usage.

### Tenant

Uses WhatsApp only. Receives reminders, pays using any UPI app, sends a
screenshot, receives an acknowledgement, and receives a
payment-confirmed message only after confirmation.

### Platform operator

An internal support/admin role may be needed later, but a platform
super-admin dashboard is not part of the MVP.

## 4. MVP scope

### Included

-   Owner email/password authentication.
-   One owner account per PG business in the initial experience.
-   Tenant add/edit/search/deactivation.
-   Individual tenant rent amount and recurring due date.
-   Effective-dated rent changes.
-   Independent rent-due generation.
-   WhatsApp reminders and incoming message/image handling.
-   Private screenshot storage.
-   OCR/AI extraction of visible amount, date, and reference details.
-   Duplicate transaction-reference checks where possible.
-   Payment submission review queue.
-   Owner manual payment confirmation.
-   Payment statuses and audit history.
-   Per-tenant reminder pause/resume.
-   Configurable reminder schedule and grace period.
-   Owner dashboard and WhatsApp notifications.
-   Monthly subscription tiers based on active tenant count.

### Explicitly out of scope

Electricity, water, maintenance, mess/food charges, announcements,
visitor management, room/bed allocation, tenant app/login, staff
accounts, accounting/tax filing, partial payments, late fees,
personalized AI-written messages, a full payment gateway checkout,
complex multi-property management, and a platform super-admin dashboard.

## 5. Core business rules

### Individual due dates

Each tenant has their own recurring due date. Do not assume all tenants
pay on the first of the month.

### Due date versus rental period

The due date is the start of the next rental period. Example: rent due
December 10 covers December 10 through the next cycle boundary; rent due
January 10 covers the following cycle. Store **due date**, **period
start**, **period end**, and **amount** separately. Finalize whether
period end is inclusive or exclusive during implementation and use it
consistently.

### Independent rent dues

Generate rent dues independently for each tenant and each cycle. An
unpaid previous cycle must not block creation of the next cycle.

### Rent changes

Rent may change over time. Store rent terms with effective dates.
Existing rent dues retain the amount that applied to them; never
overwrite historical rent dues when the current rent changes.

### Tenant move-out

Mark tenants inactive rather than deleting them. Preserve all history,
stop future rent dues after the applicable end date, stop reminders,
and exclude inactive tenants from the active-tenant subscription count.

### Partial payments and late fees

Partial payments are out of scope. The MVP assumes one full rent payment
per rent due. A grace period is allowed, but no late fee is charged.
After the grace period, notify the owner while continuing reminders
according to settings unless paused or Paid.

### Reminders

Reminders run on a configurable schedule until the rent due is Paid or
reminders are paused. Once Paid, reminders stop for that rent due.
Pausing reminders must not delete or change the rent due.

### Message templates

Use standard reusable templates with variables such as tenant name,
amount, due date, rental period, and PG name. Do not generate
personalized AI-written messages in the MVP.

## 6. Payment submission and verification

### Payment methods

Tenants may pay through any UPI app they choose (PhonePe, Google Pay,
Paytm, BHIM, etc.). No single payment app is mandated.

### Screenshot intake

When a tenant sends an image: 1. Receive the WhatsApp message and
identify the tenant/account. 2. Deduplicate using the provider message
ID where available. 3. Store the original image in private storage. 4.
Create a payment-submission record. 5. Run OCR/AI to extract visible
amount, transaction/reference ID, date/time, and other relevant details.
6. Check for duplicate references within the appropriate account scope.
7. Associate the submission with a likely rent due when possible.
8. Acknowledge receipt to the tenant and notify the owner when review is
needed.

### Critical safeguard

A screenshot, OCR result, transaction reference printed in an image, or
tenant claim does **not** prove that funds reached the owner's account.
AI must never mark a payment Paid based only on screenshot appearance or
extracted text.

Automatic confirmation is allowed only when a reliable transaction
record from a trusted source can be matched under explicit safety rules.
If no trusted feed exists, the owner manually checks their actual
bank/UPI records and confirms receipt.

### Hybrid confirmation

**Trusted-source path:** Match a reliable transaction record to the
rent due. If the match meets defined rules, record an automatic
confirmation and its source.

**Screenshot-only path:** Keep the submission for owner review. The
owner checks actual receipt and manually marks the rent due Paid. Do
not tell the tenant payment is confirmed before this step.

### Unclear screenshot

Acknowledge receipt, ask for a clearer screenshot, allow a bounded
number of retries, then set the submission to Under review and notify
the owner. The retry count is an open decision.

### Tenant messages

Keep these messages distinct: - Screenshot received --- image arrived;
payment is not yet confirmed. - Resend requested --- image is unclear. -
Under review --- owner verification is required. - Payment confirmed ---
send only after trusted-source or owner confirmation.

### Statuses

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  Pending                             No payment submission received for
                                      this rent due

  Submitted                           Screenshot/payment submission
                                      received and awaiting processing or
                                      review

  Under review                        Submission needs owner attention or
                                      cannot be reliably matched

  Paid                                Confirmed through a trusted source
                                      or manually by the owner
  -----------------------------------------------------------------------

Submitted and Under review are not Paid. Reminders continue according to
policy until Paid or paused.

### Confirmation audit trail

Record the rent due, amount, timestamp, confirmation method/source,
owner identity if manually confirmed, transaction reference/source
record where available, and any later correction as a separate auditable
event.

## 7. End-to-end user journeys

### Owner onboarding

1.  Owner creates an account or signs in.
2.  Owner configures the PG account.
3.  Owner connects WhatsApp and verifies connection health.
4.  Owner adds tenants with phone numbers, rent amounts, due dates, and
    start dates.
5.  Owner configures reminder schedule and grace period.
6.  System generates rent dues.
7.  Owner lands on the collection dashboard.

### Normal rent cycle

1.  System creates the tenant's rent due.
2.  Reminder is sent at the configured time.
3.  Tenant pays using their preferred UPI app.
4.  Tenant sends a screenshot through WhatsApp.
5.  System stores it and acknowledges receipt.
6.  OCR/AI extracts visible details and checks duplicates.
7.  Trusted transaction record is matched, or owner reviews and verifies
    actual receipt.
8.  Payment is marked Paid with an audit record.
9.  Tenant receives confirmation.
10. Reminders stop for that rent due; the next cycle remains
    independent.

### No screenshot received

Continue scheduled reminders. After the grace period, notify the owner
through dashboard and WhatsApp. Keep the rent due Pending.

### Unclear screenshot

Ask for a clearer screenshot. After the retry limit, set Under review
and notify the owner. Owner inspects the original image and verifies
receipt before marking Paid.

### Owner manually confirms

Owner opens the submission, checks the screenshot and actual bank/UPI
receipt, selects Mark as Paid, confirms the action, and the system
records who confirmed and when. Tenant receives confirmation and
reminders stop.

### Rent change

Owner changes rent and selects an effective date/cycle. Historical terms
and rent dues remain unchanged; future rent dues use the new amount.

### Tenant move-out

Owner marks tenant inactive and enters the applicable end date. Future
rent dues/reminders stop, history remains accessible, and
active-tenant usage is recalculated.

## 8. Owner dashboard information architecture

Design mobile-first and responsive. Prioritize daily operations over
dense reporting.

### Main navigation

1.  Overview
2.  Tenants
3.  Payments / Review queue
4.  Rent history
5.  Settings

Account/profile and subscription details can sit in the header or
settings.

### Overview

Answer immediately: - Expected rent for the selected period. - Collected
rent. - Pending rent. - Overdue rent due count. - Active tenant
count. - Payment submissions needing attention. - Recent
confirmations. - WhatsApp connection health.

Make the reporting period and calculation basis explicit. Since tenants
have individual due dates, do not imply all rent follows a
calendar-month cycle unless the metric is actually defined that way.

### Tenant list

Support search by name/phone, Active/Inactive filters, payment-status
filters, due-date/overdue filters, and a clear Add tenant action. Show
name, phone, current rent, recurring due date, current due
status, reminder-paused state, and link to details.

### Add/edit tenant

Likely fields: full name, WhatsApp phone with country code, rent amount,
recurring due date, rental start date/first period start, active status,
and optional internal note. Validate phone, positive rent, due date, and
start date. Warn before a rent change affects future rent dues. Avoid
collecting unnecessary sensitive data.

### Tenant details

Show contact details, active state, current rent and effective date, due
date, reminder state/control, current due, rent/payment history,
submissions, and audit events. Actions: edit, change rent with effective
date, pause/resume reminders, mark inactive, open submission.

### Payment review queue

Show tenant, submission time, extracted amount, reference, likely
rent due/period, extraction result, duplicate warning, status, and
screenshot preview. Allow owner to open the original image, inspect
extracted fields, and mark Paid only after verifying actual receipt.
Make the action deliberate and auditable.

### Rent history

Show tenant, rental period, due date, amount due, status, submission
date, confirmation date, and confirmation source. Filter by period,
tenant, status, and overdue state.

### Settings

WhatsApp connection/health, reminder schedule, grace period, standard
message templates (editable only if implementation scope permits),
subscription plan/active-tenant limit, and account details.

### Required UI states

Design populated, empty, loading, error, disabled, and success states: -
No tenants yet. - No submissions to review. - No rent dues in selected
period. - Search with no results. - WhatsApp disconnected or
reconnecting. - Message delivery failed. - Image upload/processing
failed. - OCR unable to extract details. - Duplicate reference
detected. - Payment confirmed. - Tenant deactivated. - Tenant limit
reached. - Network/API failure with recovery guidance.

## 9. WhatsApp interaction and provider

Tenants use WhatsApp only. Message categories: upcoming reminder,
due-today reminder, overdue reminder, screenshot received, clearer
screenshot request, under-review notice, payment confirmation, and a
neutral help response.

Use only necessary variables: tenant name, amount, due date, rental
period, PG name, and owner-provided payment instructions. Never expose
another tenant's data.

Handle incoming text, images, duplicate messages, unsupported files,
media download failures, submissions outside an expected cycle, and
screenshots sent after an rent due is already Paid. Do not create a
second confirmation automatically.

**Selected provider: Wapio.io.** Validate current documentation and
terms before implementation: - API authentication and webhook support. -
Outbound text messaging. - Incoming text and image/media handling. -
Media download/retrieval. - Delivery callbacks and status reporting. -
Number/session connection lifecycle and reconnection. - Rate limits,
pricing, and reliability. - Commercial multi-customer/multi-number
support. - WhatsApp policy and account-risk implications.

Do not assume an unofficial WhatsApp Web session is equivalent to the
official WhatsApp Business Platform. Verify suitability for the intended
commercial SaaS use.

## 10. Proposed technical architecture

This is the proposed direction; each integration still needs validation.

  -----------------------------------------------------------------------
  Layer                   Proposed choice         Responsibility
  ----------------------- ----------------------- -----------------------
  Owner web app           Next.js + TypeScript    Dashboard and owner
                                                  workflows

  Backend/API             Next.js server routes   Business logic and
                          or small API            secure data access

  Database                PostgreSQL              Source of truth

  Authentication          Managed auth or robust  Owner sign-in
                          auth library            

  Workflow automation     n8n                     Scheduled and
                                                  event-driven automation

  WhatsApp                Wapio.io                Message/media transport

  OCR/AI                  OCR service or vision   Extract visible details
                          model behind an         
                          abstraction             

  File storage            Private object storage  Original screenshots

  Hosting                 Managed web hosting,    Production
                          managed PostgreSQL,     infrastructure
                          separate n8n hosting    
  -----------------------------------------------------------------------

### Responsibility boundary

Database/application owns tenants, rent terms, rent dues, submissions,
confirmations, reminder state, subscriptions, and audit events. n8n
receives/processes webhooks, schedules reminders, calls application
APIs, sends messages, coordinates OCR, and reports workflow outcomes. Do
not store business truth only in n8n execution history.

### Suggested workflows

**A. Rent due generation:** scheduled trigger → find eligible tenants
→ calculate next period → check unique key → create missing rent dues
→ log result.

**B. Reminder scheduler:** find eligible unpaid rent dues → exclude
paused reminders → check schedule-slot idempotency → send template →
record provider response → retry safely.

**C. Incoming WhatsApp:** validate webhook → deduplicate event →
identify account/tenant → download/store media → create submission →
trigger extraction → check duplicate reference → set status →
acknowledge tenant → notify owner if needed.

**D. Extraction/review:** extract visible fields → associate likely
rent due → check duplicates → never mark Paid from screenshot alone →
update submission and alert owner.

**E. Confirmation:** owner or trusted source confirms → validate not
already Paid → create confirmation record → update rent due
transactionally → stop reminders → notify tenant → update dashboard →
audit.

**F. Grace-period escalation:** find unpaid rent dues past grace →
deduplicate alert → notify owner → continue tenant reminders unless
paused/Paid.

**G. Tenant deactivation:** record end date → stop future
rent dues/reminders → preserve history → recalculate active tenant
usage.

### Reliability requirements

Idempotent webhook processing; unique tenant/period rent due key;
unique rent due/reminder-slot key; duplicate provider message
detection; duplicate reference checks; safe retries with backoff; no
duplicate confirmation; no reminders after Paid; visible workflow
failure logging; secrets kept server-side.

## 11. Conceptual data model

Suggested entities: - `property_accounts`: one account per PG business,
settings and subscription relationship. - `owner_users`: owner login
identity linked to an account. - `tenants`: tenant identity, WhatsApp
contact, active state, move-in/out details. - `tenant_rent_terms`: rent
amount and due-date rule with effective dates. - `rent_dues`:
amount owed for one rental period, due date, period start/end, status. -
`payment_submissions`: incoming screenshot/message, storage reference,
extracted fields, processing state, duplicate warnings. -
`payment_confirmations`: confirmation source, timestamp, amount,
reference, confirming owner. - `reminder_events`: schedule, send
attempt, provider message ID, delivery result, retry state. -
`notifications`: owner alerts and read/delivery state. -
`subscription_plans`: plan definitions and active-tenant limits. -
`subscriptions`: account plan, billing state, entitlement state. -
`audit_events`: important actions and state changes.

Every customer-owned record must be account-scoped. Every API and
background workflow must enforce account scope. Do not trust a
tenant/rent due ID supplied by the browser without authorization
checks.

Important constraints: - Stable IDs, not names, are identifiers. - Store
currency as exact decimal or integer minor units, never floating
point. - Store timestamps consistently and display in the account
timezone. - Keep OCR-extracted values separate from confirmed values. -
Preserve historical rent amounts. - Prevent duplicate rent dues and
duplicate confirmations. - Audit important changes.

## 12. Subscription model

Monthly subscription tiers are based on active tenant count because
tenant count affects messaging and AI/OCR usage.

-   Show each plan's active-tenant limit before purchase.
-   Count only active tenants.
-   Inactive tenants do not count.
-   Do not silently upgrade the account.
-   Warn before the limit and provide an upgrade path.
-   Define over-limit behavior explicitly; a reasonable MVP approach is
    to prevent adding another active tenant while preserving existing
    records and service.
-   Store plan entitlements in configuration/database, not hard-coded UI
    logic.

Exact prices, tiers, billing provider, and billing lifecycle remain open
decisions.

## 13. Security and privacy

The product stores phone numbers, rent records, and payment screenshots.
Minimum safeguards: - Secure owner authentication and session
handling. - Authorization and account isolation on every API. - Private
screenshot storage with short-lived authorized access URLs. - Validate
upload type and size. - Protect webhook endpoints. - Keep provider
keys/secrets server-side. - Avoid logging screenshots, credentials, and
unnecessary personal data. - Rate-limit sensitive endpoints. - Audit
manual confirmations and account changes. - Back up the database. -
Define screenshot retention/deletion. - Allow safe WhatsApp
disconnection. - Handle provider outages without corrupting business
state.

Do not claim certifications or legal compliance that have not been
obtained.

## 14. Major risks to validate

1.  **Wapio suitability:** Verify API/webhook/media features, commercial
    use, multi-customer support, pricing, reliability, reconnection, and
    policy implications.
2.  **Payment verification:** Determine whether a trusted transaction
    feed can be accessed with proper permissions. If not, ship manual
    owner confirmation and describe it honestly.
3.  **Month-end due dates:** Define behavior for due dates 29/30/31 in
    shorter months.
4.  **Reminder timing:** Choose defaults and appropriate sending hours;
    prevent duplicate sends.
5.  **Messaging consent/policy:** Validate opt-in, templates, and
    approved messaging methods before production use.

## 15. Claude Design UI/UX handoff

Use the visual references attached in Claude Design as the visual source
of truth. This section is a functional design brief, not a request to
invent a new brand.

### Expected design deliverables

-   A reusable design system derived from the attached references.
-   Responsive mobile and desktop layouts.
-   Production-oriented screens and reusable components.
-   Form validation and feedback patterns.
-   Empty, loading, error, disabled, and success states.
-   Accessible status labels and contrast.
-   Realistic sample data for 130--180 tenants.
-   Clickable prototype/linked flows if supported.
-   Handoff notes for components, typography, spacing, responsive
    behavior, and interactions.

### Screens

**Authentication:** sign in, forgot/reset password, initial setup if
included.

**Overview:** collection metrics, selected reporting period, active
tenant count, review queue preview, recent confirmations, WhatsApp
connection health, warnings.

**Tenants:** list/table, search, filters, add/edit tenant, details,
rent-change flow, move-out/deactivation, pause/resume reminders.

**Payments:** review queue, submission detail, screenshot preview,
extracted details, duplicate warning, mark-Paid confirmation, Under
review state, empty queue.

**Rent history:** rent due/payment list, filters, tenant-specific
history, separate due date/rental period/confirmation date.

**Settings:** WhatsApp connection, reminder schedule, grace period,
plan/tenant usage, account settings.

### Critical interaction rules

-   Pending, Submitted, Under review, and Paid must be visually
    distinct.
-   Submitted must not look like a successful payment.
-   Screenshot received must not look like payment confirmed.
-   Show rental period and due date separately.
-   Show reminder paused state.
-   Make active tenant count and plan limit understandable.
-   Require deliberate confirmation before Mark as Paid.
-   Make important warnings visible without hover.
-   Essential owner tasks must work on phone without horizontal
    scrolling.
-   Desktop can use tables and detail panels where helpful.
-   Keep common daily tasks reachable in a small number of taps.

### Realistic sample data

Use a large enough dataset to stress the layout: 130--180 active
tenants, varied rent amounts and due dates, Pending/Submitted/Under
review/Paid records, some inactive tenants, a paused tenant, and at
least one recent rent change. Do not design only for three generic
tenants.

### Visual boundaries

The references determine colors, typography, icon style, surfaces,
radius, borders, shadows, spacing, density, and overall visual
personality. Do not override them with a generic SaaS theme. Prioritize
clarity, trust, and operational usability.

## 16. Build and launch milestones

**Milestone 1 --- WhatsApp proof of concept** Connect the intended
number; test outbound text, incoming text, incoming image, media
retrieval, webhook delivery, reply, disconnect, and reconnect. Document
the result and decide whether Wapio is suitable.

**Milestone 2 --- Data and rent-cycle engine** Build accounts, tenants,
effective-dated rent terms, rent dues, due-date rules, idempotency,
and audit events. Test individual dates, rent changes, inactive tenants,
unpaid previous cycles, and month-end cases.

**Milestone 3 --- Reminders** Build templates, scheduler, pause/resume,
grace-period escalation, delivery logging, and safe retries.

**Milestone 4 --- Screenshot intake** Build webhook intake, private
storage, submission records, OCR extraction, duplicate checks, tenant
acknowledgement, and owner review queue. Screenshot-only submissions
remain unconfirmed.

**Milestone 5 --- Owner dashboard** Implement the approved Claude Design
screens and connect them to real APIs/database state.

**Milestone 6 --- Confirmation and notifications** Build manual
confirmation, trusted-source confirmation only if validated, audit
trail, tenant confirmation, owner notifications, and reminder
cancellation.

**Milestone 7 --- Controlled pilot** Start with a small consenting group
before all 130--180 tenants. Measure delivery reliability, screenshot
quality, tenant understanding, owner review time, matching errors,
duplicate submissions, reminder complaints, and mobile usability.

**Milestone 8 --- Commercial readiness** Test a second independent
customer account, verify isolation and subscription enforcement, add
monitoring/backups/recovery, document support procedures, and confirm
provider commercial terms.

## 17. Acceptance checklist

### Tenant/rent

-   [ ] Owner can add/edit tenants.
-   [ ] Phone numbers are normalized.
-   [ ] Each tenant can have an individual due date.
-   [ ] Each rent due stores due date, period start/end, and amount.
-   [ ] Rent changes preserve old terms and rent dues.
-   [ ] Inactive tenants retain history and stop future
    reminders/rent dues.
-   [ ] Inactive tenants do not count toward tenant limits.

### Rent engine

-   [ ] Rent dues are generated independently per tenant.
-   [ ] An unpaid prior cycle does not block the next cycle.
-   [ ] Duplicate rent dues are prevented.
-   [ ] Month-end rule is defined and tested.
-   [ ] Rental-period boundaries are consistent.

### WhatsApp

-   [ ] Outbound messages work.
-   [ ] Incoming text and images work.
-   [ ] Media is stored privately.
-   [ ] Duplicate webhooks do not create duplicate submissions.
-   [ ] Connection failure is visible and recoverable.
-   [ ] Messaging method/templates comply with provider/platform
    requirements.
-   [ ] Tenant messages never expose another tenant's data.

### Payment

-   [ ] Screenshot creates a submission, not a Paid status.
-   [ ] OCR values are separate from confirmed values.
-   [ ] Unclear screenshots trigger resend flow.
-   [ ] Retry limit escalates to owner.
-   [ ] Duplicate references are flagged.
-   [ ] Owner can inspect original screenshot.
-   [ ] Manual confirmation is deliberate and audited.
-   [ ] Tenant confirmation is sent only after confirmation.
-   [ ] Paid stops reminders.
-   [ ] Duplicate confirmation is prevented.

### Dashboard and SaaS

-   [ ] Reporting period and metric calculations are explicit.
-   [ ] Search and filters work.
-   [ ] Review queue works on mobile.
-   [ ] Statuses are clearly distinct.
-   [ ] Reminder pause/resume works.
-   [ ] Empty/loading/error/success states exist.
-   [ ] Every API enforces account scope.
-   [ ] Subscription limit is enforced without silent upgrade.
-   [ ] Secrets remain server-side and screenshots private.
-   [ ] Backups and recovery process exist.

## 18. Open decisions

These can be resolved during implementation; UI design can use flexible
settings or neutral placeholders: 1. Wapio API/webhook/media
capabilities, commercial suitability, multi-customer support,
reliability, pricing, and policy implications. 2. Availability of a
trusted bank/UPI transaction data source. 3. Month-end behavior for
recurring due dates 29/30/31. 4. Default grace-period duration. 5.
Default reminder schedule and permitted sending hours. 6. Maximum
unclear-screenshot resend attempts. 7. Account timezone. 8. Subscription
tiers, prices, billing provider, and over-limit behavior. 9. Screenshot
retention/deletion policy. 10. Tenant matching rules for shared or
changed phone numbers. 11. Inclusive/exclusive rental period end
convention. 12. First rent due setup during onboarding.

## 19. Instructions to builders

-   Treat this brief as the product requirements baseline.
-   Treat attached Claude Design references as the visual source of
    truth.
-   Do not silently add out-of-scope features.
-   Do not remove individual due dates.
-   Do not merge due date and rental period into one field.
-   Do not overwrite historical rent amounts.
-   Never let AI confirm payment based only on a screenshot.
-   Do not make n8n the source of truth.
-   Do not assume Wapio capabilities without current documentation and
    testing.
-   Prove the WhatsApp integration before building the complete
    dashboard.
-   Keep customer data account-scoped from day one.
-   Make uncertain states and failures visible.

## 20. Final product definition

A PG owner signs into a simple mobile-first dashboard, adds tenants with
individual rent amounts and due dates, and connects the PG's WhatsApp
channel. The system creates rent dues independently, sends
scheduled reminders, receives screenshots through WhatsApp, extracts
visible details, and organizes submissions for review. A payment becomes
Paid only when a trusted transaction source confirms it or the owner
manually verifies receipt. The system records the confirmation, informs
the tenant, stops reminders for that rent due, and continues managing
future rental cycles.

**The first release does one job well: make PG rent collection easier,
more organized, and less dependent on manual WhatsApp follow-ups.**
