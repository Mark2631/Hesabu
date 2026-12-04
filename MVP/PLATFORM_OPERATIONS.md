# Hesabu platform operations and pilot subscriptions

## Operations portal

The signed-in account with an active row in `public.platform_members` receives the **Hesabu Operations** entry in the account menu. The first platform administrator is granted by matching the configured owner email during the migration. Platform roles are independent of business membership roles.

The portal currently contains:

- **Overview:** aggregate business, subscription, support and marketer counts, plus recent businesses and open requests.
- **Businesses:** a paginated RPC (maximum 100 per request) returning only business identity, owner contact, county, industry and subscription metadata. It does not expose sales, stock, expenses or ledger rows.
- **Support desk:** review and update customer inquiries, complaints, billing questions and technical requests. Customers can see staff responses in their Help Centre request history.
- **Marketers:** a staff-managed marketer register with referral codes, territory, commission rate and status. This is not yet a marketer login/invitation system; marketers cannot access the portal or submit leads themselves.
- **Help centre:** create, edit, publish/unpublish and delete concise FAQs. Six starter answers are seeded.
- **Subscriptions:** assign a plan, status and optional payment reference. Activation is manual during the pilot.

All platform tables have RLS. The helper functions in `app_private` check the caller's platform role. Business owners and managers can read only their own business subscription. Customers can create and read only their own support requests. Platform access is not inherited from being a business owner.

## Packages

All prices are monthly in KES.

| Package | Price | Team seats | Document captures | Product allowance |
|---|---:|---:|---:|---:|
| Basic | 199 | 1 | 25 | 100 |
| Gold | 299 | 3 | 100 | 1,000 |
| Diamond | 599 | 10 | 500 | 5,000 |

Basic includes core sales, expenses, stock, customer/supplier balances and basic reports. Gold adds expanded document capture, advanced reports, Excel exports, WhatsApp-ready summaries and priority support. Diamond adds the largest allowances and guided onboarding.

**Pilot limitations:** the plans and limits are stored as entitlements and displayed to customers, but automated usage enforcement is not yet wired into every write path. M-Pesa STK Push, recurring billing, automatic renewals and automated payment reconciliation are not implemented. The portal must not mark a plan active until payment has been confirmed manually. No payment is simulated.

## Data and performance strategy

- Every business-owned record remains scoped by `business_id` and protected by RLS.
- Uploaded photos and PDFs remain in private Supabase Storage; PostgreSQL stores metadata and extracted fields, not binary file contents.
- New operational queues have indexes on business/requester/status/time fields. Foreign keys added in the new tables are indexed.
- Platform dashboard counts are returned as aggregates. The business directory RPC returns a small set of profile fields and has a hard page size cap of 100.
- Existing unused indexes were not removed. The pilot has almost no query history, so an "unused" warning is not enough evidence to drop an index that may be needed as a business grows.
- Table partitioning and separate databases are not justified at the current volume.

**Known scaling work:** `businessRows` now fetches stable 500-row pages, avoiding PostgREST's default response cap silently hiding older records. However, `getCloudWorkspace` still hydrates all visible operational rows into browser memory when a workspace opens. That is manageable for the current pilot, but it is not the long-term pattern for businesses with years of invoices, payments and journal lines. The next data-performance phase should move large tables to screen-level cursor/range pagination and move lifetime dashboard/report totals into aggregate RPCs. Do not add arbitrary row caps that silently hide older transactions or corrupt financial totals.

## Security and release notes

- The operations portal is visible only after the backend confirms an active platform role.
- Platform staff can access support records and limited customer directory information; the portal does not grant general access to business ledgers.
- Public users can read published FAQs and active package descriptions only.
- Support intake currently requires an authenticated customer account. Email/push notifications are not yet connected.
- Supabase Auth's leaked-password protection remains disabled and should be enabled in Auth security settings before broad public onboarding.
- The operations UI is on the preview branch. The database migrations are additive; they create new platform tables, policies, indexes, entitlement checks and seed data without rewriting existing business transactions.
