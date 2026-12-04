import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migration = await readFile(resolve(root, 'supabase/migrations/20261204140000_update_subscription_feature_copy.sql'), 'utf8');

test('package copy matches the enforceable seat, document and product allowances', () => {
  for (const value of [
    '1 team seat including owner',
    '25 document captures per month',
    'Up to 3 team seats including owner',
    '100 document captures per month',
    'Up to 1,000 active products',
    'Up to 10 team seats including owner',
    '500 document captures per month',
    'Up to 5,000 active products',
  ]) assert.ok(migration.includes(value), value);
  assert.ok(!migration.includes('Advanced reports and Excel exports'));
  assert.ok(!migration.includes('WhatsApp-ready daily summary'));
});
