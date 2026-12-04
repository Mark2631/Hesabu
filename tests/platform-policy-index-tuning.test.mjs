import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migration = await readFile(resolve(root, 'supabase/migrations/20261204120000_platform_policy_and_index_tuning.sql'), 'utf8');

test('platform foreign keys have supporting indexes', () => {
  for (const index of [
    'platform_marketers_created_by_idx',
    'platform_tickets_assigned_to_idx',
    'platform_faqs_created_by_idx',
    'business_subscriptions_activated_by_idx',
  ]) assert.ok(migration.includes(index), index);
});

test('read policies are separate from writes to avoid duplicate permissive SELECT rules', () => {
  for (const policy of [
    'platform_members_admin_insert',
    'platform_members_admin_update',
    'platform_members_admin_delete',
    'platform_marketers_admin_insert',
    'platform_marketers_admin_update',
    'platform_marketers_admin_delete',
    'platform_faqs_staff_insert',
    'platform_faqs_staff_update',
    'platform_faqs_staff_delete',
    'subscription_plans_admin_insert',
    'subscription_plans_admin_update',
    'subscription_plans_admin_delete',
    'business_subscriptions_admin_insert',
    'business_subscriptions_admin_update',
    'business_subscriptions_admin_delete',
  ]) assert.ok(migration.includes(policy), policy);
  assert.ok(!/create policy .*_manage on public\.(platform_members|platform_marketers|platform_faqs|subscription_plans|business_subscriptions)\s+for all/i.test(migration));
});
