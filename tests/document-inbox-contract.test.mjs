import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const authClient = await readFile(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
const inbox = await readFile(new URL('../src/DocumentInbox.tsx', import.meta.url), 'utf8');
const migration = await readFile(new URL('../MVP/supabase/migrations/202612030001_business_documents_pdf_support.sql', import.meta.url), 'utf8');

test('signup preserves onboarding while email confirmation is pending', () => {
  assert.match(app, /savePendingOnboarding\(input\);\s*const result = await signUpWithPassword\(input\);/);
  assert.match(app, /email_confirmation_required/);
  assert.match(app, /Your account has been created\. Check your inbox/);
});

test('Supabase confirmation redirects restore the session before workspace recovery', () => {
  assert.match(authClient, /export async function restoreSessionFromUrl/);
  assert.match(authClient, /params\.get\('access_token'\)/);
  assert.match(authClient, /params\.get\('refresh_token'\)/);
  assert.match(app, /await restoreSessionFromUrl\(\);\s*const result = await restoreCloudSession\(\);/);
});

test('document inbox accepts private image and PDF uploads and uses the Gemini reader', () => {
  assert.match(inbox, /image\/jpeg/);
  assert.match(inbox, /image\/png/);
  assert.match(inbox, /image\/webp/);
  assert.match(inbox, /application\/pdf/);
  assert.match(inbox, /8 \* 1024 \* 1024/);
  assert.match(authClient, /storage\/v1\/object\/business-photos/);
  assert.match(authClient, /functions\/v1\/process-business-document/);
  assert.match(inbox, /Nothing is posted to your accounts without your review/);
  assert.match(inbox, /indexedDB\.open/);
  assert.match(inbox, /Saved on this device/);
  assert.match(inbox, /addEventListener\('online'/);
  assert.doesNotMatch(inbox, /postCloudSale|postCloudExpense|postCloudPayment/);
});

test('PDF support keeps the business-record bucket private and size-limited', () => {
  assert.match(migration, /set allowed_mime_types = array\['image\/jpeg', 'image\/png', 'image\/webp', 'application\/pdf'\]/);
  assert.match(migration, /public = false/);
  assert.match(migration, /file_size_limit = 8388608/);
  assert.match(migration, /application\/pdf/);
});

test('manual stock-in is separate from purchase orders and accessible from Inventory', () => {
  assert.match(app, /Record stock movement/);
  assert.match(app, /onAddStock=\{\(\) => setDialog\(\{ kind: 'stock-add' \}\)\}/);
  assert.match(app, /dialog\?\.kind === 'stock-add'/);
});
