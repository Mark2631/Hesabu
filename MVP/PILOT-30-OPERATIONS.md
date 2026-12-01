# Hesabu — first 30 business pilot

Status: preparation plan for the first controlled cohort. This is an operating plan, not evidence that the pilot has already run.

## Pilot objective

Find out whether independent Kenyan micro and small businesses can reliably record daily sales, expenses and stock in Hesabu, understand the numbers it returns, and choose to keep using it after initial onboarding.

The first cohort is for learning product behaviour and support burden, not for proving national market size or investor traction.

## Cohort design

Recruit 30 businesses, not 30 individual accounts. Aim for a mix of:
- 12 small retail / dukas
- 6 food, hospitality or bakery operators
- 5 wholesale or distribution businesses
- 4 service businesses
- 3 small production businesses

Use these as recruitment targets, not quotas that must be filled at the expense of fit. Prioritise owners who currently use notebooks, calculator + M-Pesa messages, or disconnected spreadsheets and who personally handle daily records.

Avoid enrolling businesses that expect eTIMS certification, automated M-Pesa reconciliation, payroll, multi-branch consolidation or automatic AI bookkeeping during this pilot. Those capabilities are not verified launch features.

## Entry criteria

Each pilot business should:
1. Have one owner who can attend a 30–45 minute onboarding.
2. Have a real product/service list and a normal week of sales activity.
3. Agree to record real transactions in Hesabu for at least 10 business days.
4. Identify one person responsible for daily entry.
5. Agree to short check-ins and report errors quickly.
6. Understand that the pilot is not a replacement for statutory accounting or tax advice.

Do not collect customer identity documents or unnecessary personal information. Use test data for any training demonstration.

## Customer journey to observe

### 1. Discovery
Explain the problem in plain language: Hesabu keeps sales, money received, expenses, stock and customer balances in one place. Do not lead with AI.

### 2. Account and business setup
The owner creates an account, confirms their email if required by the configured Auth settings, creates the business and lands in the real cloud workspace. Record any point where they need help or abandon the process.

### 3. First useful outcome
Guide the owner to:
- Add one or more products/services with correct selling prices and opening quantities where relevant.
- Record one real sale with the correct payment method.
- Record one real operating expense.
- Check the home screen and explain what the totals mean.

The first session is complete only when the records persist after refresh and the owner can find them again.

### 4. Daily use
Ask the business to record normal sales, payments, expenses and stock changes each trading day. Avoid entering transactions on their behalf unless the task is explicitly a guided training exercise.

### 5. Review
At the end of the first week, reconcile a sample of Hesabu records against the owner's source book, receipts or cash/M-Pesa notes. Record mismatches; do not silently correct the source.

### 6. Continued use
At day 10–14, ask whether the owner wants to continue, what they stopped using, what still happens in the notebook, and what value they would pay to retain.

## 14-day operating rhythm

| Timing | Activity | Evidence to capture |
|---|---|---|
| Day 0 | 30–45 min guided setup | Signup completion, time to first product, first sale and first expense |
| Day 1 | Short check-in | Login success, first real use, blockers |
| Day 3 | Usage check | Active days, records entered, errors and support requests |
| Day 7 | Reconciliation review | Sample transaction accuracy, stock discrepancies, user confidence |
| Day 10 | Independent-use check | Whether user can complete core tasks without help |
| Day 14 | Retention interview | Continued-use intent, feature gaps, willingness to pay |

## Core pilot metrics

Measure by business, not by individual user.

| Metric | Definition | Initial target |
|---|---|---:|
| Activation | Business records first product, first sale and first expense | 24/30 |
| Time to value | Minutes from first login to first saved sale | Median under 20 min |
| Week-one active | Business records at least one real transaction on 3 separate days | 21/30 |
| Core task success | Owner completes sale and expense without staff assistance | 24/30 |
| Record accuracy | Audited sample matches source records | At least 95% |
| Week-two retention | Business records at least one real transaction on 2+ days in week two | 18/30 |
| Critical data incidents | Lost, duplicated or cross-business financial records | 0 |
| Support burden | Unplanned founder support time per business after day 2 | Under 15 min/day |

These are pilot decision thresholds, not external industry benchmarks. Change them only after documenting why.

## Daily event log

For each business, capture:
- Business ID / cohort number (avoid storing unnecessary personal identifiers in the research sheet)
- Date and active day
- Whether owner or staff used Hesabu
- Sales, expenses, products and stock adjustments entered (counts only)
- Failed actions and exact reproduction steps
- Time spent on support
- Whether the business reverted to paper or another system
- User quote or observation, clearly separated from interpretation

Do not put API keys, passwords, full customer phone numbers or raw financial documents in the pilot log.

## Issue severity

- P0 — data exposure, cross-business access, lost or duplicated financial records. Stop onboarding new businesses immediately.
- P1 — core sale, payment, expense or stock workflow blocked. Pause affected users until fixed.
- P2 — confusing labels, slow screens, layout defects or non-critical workflow friction. Record and prioritise.
- P3 — enhancement requests that do not block daily use. Add to backlog; do not expand the pilot scope automatically.

## Pilot decision at day 14

- Continue to 60 businesses if there are zero P0 incidents, record accuracy is at least 95%, at least 18/30 businesses remain active in week two, and most owners can complete core tasks independently.
- Extend the 30-business pilot if activation is good but retention or accuracy misses target and the cause is fixable within a short cycle.
- Pause onboarding if there is any unresolved P0 incident, repeated financial inconsistency, or a core workflow that requires founder intervention for normal use.

## Scope boundaries during the pilot

Available today in the cloud workspace: sales and invoices, manual payment records, products and stock, purchasing, expenses, customer and supplier balances, reports, team access and record-based answers.

Not to be represented as live integrations: automated M-Pesa STK Push/reconciliation, automatic WhatsApp delivery, KRA eTIMS certification, automatic tax filing, generative AI bookkeeping or automatic document-to-ledger posting.

The photo inbox and Gemini document-reading workflow are in preview code. They require an isolated database migration, Edge Function deployment and Google API secret configuration before real pilot use. Extracted values must remain drafts until a human checks and records them.

## Founder rule

Do not measure success by how many people say the idea is good. Measure whether a real business records real work repeatedly, trusts the resulting numbers, and asks to keep using the product.
