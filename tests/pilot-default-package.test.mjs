import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migration = await readFile(resolve(root, 'supabase/migrations/20261204150000_pilot_default_package_and_seat_indexes.sql'), 'utf8');

test('businesses without a paid subscription are represented as Basic pilot accounts', () => {
  assert.ok(migration.includes("coalesce(s.plan_code, 'basic')"));
  assert.ok(migration.includes("coalesce(s.status, 'pilot')"));
  assert.ok(migration.includes('not exists ('));
  assert.ok(migration.includes('select 1 from public.business_subscriptions bs where bs.business_id = b.id'));
});

test('seat enforcement has partial indexes for active memberships and pending invitations', () => {
  assert.ok(migration.includes('business_members_active_seats_idx'));
  assert.ok(migration.includes('business_invitations_pending_seats_idx'));
});
