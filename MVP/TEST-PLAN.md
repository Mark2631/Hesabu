# Hesabu MVP verification plan

## Current release checks

Current code branch: `pilot/30-business-readiness` (preview only; not merged to `main`).

- [x] Preview build passed: 99/99 automated tests, TypeScript project build and Vite production build. This verifies the code build, not live Supabase end-to-end behaviour.
- [x] Confirmed the connected Hesabu Supabase project is active and healthy.
- [x] Confirmed all nine expected database migrations are recorded on the project.
- [x] Inspected the public schema: all public tables have RLS enabled; no anonymous table grants or anonymous execution grants on the business-operation RPCs were found.
- [x] Ran Supabase security, performance and health advisors. Health returned no findings. Security reports leaked-password protection disabled. Performance reports unused indexes on the currently small dataset.
- [ ] Validate the migration set and tenant-isolation SQL on a temporary Supabase branch.
- [ ] Complete live signup, login, password recovery, owner setup and invited-staff acceptance in an isolated test environment.
- [ ] Exercise owner, manager, sales, inventory and finance permissions with separate test identities.
- [ ] Complete live sale, payment, receipt matching, expense, purchase receipt and supplier-payment cycles, then reconcile the resulting records.
- [ ] Inspect browser network traffic and verify the preview end to end using separate owner and staff test accounts.
- [ ] Apply the additive photo-inbox migration only in an isolated Supabase environment first; production database remains unchanged.

The CI suite is automated unit and source-contract testing. It does **not** create Auth users, execute the tenant-isolation SQL, or prove that live browser flows work against Supabase. A temporary Supabase branch was quoted at USD 0.01344 per hour; do not create it without the user's approval.

## Auth and onboarding

- [ ] Create a user with email/password.
- [ ] Confirm a profile row is created without using user-editable metadata for authorization.
- [ ] Create a business through `create_business()`.
- [ ] Confirm owner membership and default settings are created atomically.
- [ ] Sign out and sign in again; restore the user's active business.
- [ ] Confirm a user with no membership cannot open the workspace.
- [ ] Confirm the AI and WhatsApp flags are independently saved.
- [ ] Confirm both flags can be enabled at once.
- [ ] Confirm manual entry remains available regardless of either optional flag.

## Tenant isolation

Create two test businesses with separate owners and at least one staff account.

- [ ] Business A cannot SELECT Business B records.
- [ ] Business A cannot INSERT, UPDATE or DELETE Business B rows by changing `business_id`.
- [ ] Sales staff cannot alter business settings or staff memberships.
- [ ] Inventory staff cannot post payments.
- [ ] Finance staff cannot change stock quantities unless their role explicitly grants it.
- [ ] Managers cannot add or remove an owner.
- [ ] A business owner cannot accidentally remove their own owner membership.
- [ ] Anonymous requests cannot access any private business table.

## Operational records

- [ ] Sale, line items, stock movement and payment save atomically.
- [ ] A rejected sale leaves no partial invoice, stock or journal rows.
- [ ] Quantity and money totals are recomputed/validated server-side.
- [ ] Duplicate provider callbacks do not create duplicate payments.
- [ ] Unmatched receipts remain separate until an authorised allocation is made.
- [ ] Journal entries balance and posted lines cannot be silently overwritten.
- [ ] A reversal is represented by a reversing entry and an audit event.

## WhatsApp and AI

- [ ] Digest is derived from persisted records for the correct business timezone.
- [ ] Recipient number is validated and the preview is editable.
- [ ] Click-to-chat opens the right number with a readable message.
- [ ] UI tells the user to press Send; it does not claim automatic delivery.
- [ ] Scheduled sends require explicit opt-in and have delivery logs/retries.
- [ ] AI runs server-side, verifies JWT and business membership, and applies rate/cost limits.
- [ ] AI has no path to post financial changes without an explicit confirmed operation.

## UI and device coverage

- [ ] Public landing page has a clear header, value proposition, product explanation, trust section and complete footer.
- [ ] Sign-up includes independent AI and WhatsApp preferences.
- [ ] The dashboard first screen shows concise quick actions and today's key figures.
- [ ] Floating Daily digest and Ask Hesabu controls do not overlap each other or mobile navigation.
- [ ] 360px Android viewport remains readable without horizontal overflow.
- [ ] Form fields are comfortable to tap; focus and validation states are visible.
- [ ] Reduced-motion preference is respected.
- [ ] Empty, loading, error and offline states are tested.


## Photo inbox and document-reading pilot checks

- [ ] Apply `202611300001_business_photo_inbox.sql` in an isolated Supabase environment.
- [ ] Confirm the `business-photos` bucket is private and limits uploads to JPG, PNG and WebP up to 8 MB.
- [ ] Upload a camera photo as a staff member; confirm the image is compressed before transfer and stored under that business's folder.
- [ ] Confirm a different business cannot list, download or delete the image.
- [ ] Confirm staff can upload and view their business's images but cannot mark them reviewed or archive them.
- [ ] Confirm owner/manager can mark a photo reviewed or archive it.
- [ ] Deploy `process-business-document` with `GOOGLE_GEMINI_API_KEY` stored only as a Supabase Function secret.
- [ ] Test a known receipt and compare merchant, date, line items and total against the source image.
- [ ] Test blurry handwriting and verify uncertainties are surfaced rather than silently guessed.
- [ ] Confirm repeated reads return cached extraction and the five-attempt limit is enforced.
- [ ] Confirm extraction never creates or posts invoices, expenses, payments or stock movements.
- [ ] Confirm a missing Google key gives a clear not-configured message and leaves the uploaded photo intact.

The migration and Edge Function are committed to the preview branch but have **not** been applied/deployed to the live Supabase project. AI extraction is therefore not yet operational.

## Release gate

Do not merge or deploy until the isolated database tests, real Auth and staff-permission flows, financial transaction reconciliation, and live browser checks above have passed. The production database must not be used as a test fixture.
