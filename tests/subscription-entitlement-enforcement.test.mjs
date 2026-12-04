import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migration = await readFile(resolve(root, 'supabase/migrations/20261204130000_subscription_entitlement_enforcement.sql'), 'utf8');

test('package limits are returned only to authenticated business members', () => {
  assert.ok(migration.includes('app_private.get_business_entitlements(p_business_id)'));
  assert.ok(migration.includes('app_private.is_business_member(p_business_id)'));
  assert.ok(migration.includes('select app_private.get_business_entitlements(p_business_id)'));
  assert.ok(migration.includes("'can_add_product'"));
  assert.ok(migration.includes("'can_invite_member'"));
  assert.ok(migration.includes("'can_upload_document'"));
  assert.ok(migration.includes("'basic'"));
});

test('product, invitation, membership and document writes enforce plan limits server-side', () => {
  for (const name of [
    'products_enforce_plan_limit',
    'business_invitations_enforce_plan_limit',
    'business_members_enforce_plan_limit',
    'business_documents_enforce_plan_limit',
  ]) assert.ok(migration.includes(name), name);
  assert.ok(migration.includes('business_plan_limits(new.business_id)'));
  assert.ok(migration.includes('monthly_documents'));
  assert.ok(migration.includes('team_members'));
  assert.ok(migration.includes('products'));
});

test('monthly document usage uses Kenya-local calendar month boundaries', () => {
  assert.ok(migration.includes("date_trunc('month', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi'"));
});
