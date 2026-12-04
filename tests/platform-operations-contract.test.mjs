import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migration = await readFile(resolve(root, 'supabase/migrations/20261204110000_platform_operations_and_subscriptions.sql'), 'utf8');

test('platform operations tables are protected by RLS and role checks', () => {
  for (const table of ['platform_members', 'platform_marketers', 'platform_tickets', 'platform_faqs', 'subscription_plans', 'business_subscriptions']) {
    assert.ok(migration.includes('create table public.' + table), table + ' exists');
    assert.ok(migration.includes('alter table public.' + table + ' enable row level security'), table + ' RLS');
  }
  assert.ok(migration.includes('app_private.is_platform_staff()'));
  assert.ok(migration.includes('app_private.is_platform_admin()'));
  assert.ok(migration.includes('requester_user_id = (select auth.uid())'));
  assert.ok(migration.includes('platform_tickets_staff_update'));
  assert.ok(migration.includes('platform_marketers_admin_manage'));
  assert.ok(migration.includes('business_subscriptions_member_read'));
  const publicFunctions = [...migration.matchAll(/create or replace function public\.[\s\S]*?\$\$;/gi)].map(match => match[0]);
  assert.ok(publicFunctions.length >= 2);
  assert.ok(publicFunctions.every(fn => !/\bsecurity definer\b/i.test(fn.split('as $')[0])));
});

test('subscription tiers match the approved Kenyan monthly prices and limits', () => {
  for (const value of [
    "('basic', 'Basic', 199",
    "('gold', 'Gold', 299",
    "('diamond', 'Diamond', 599",
    '"team_members":1',
    '"team_members":3',
    '"team_members":10',
    '"monthly_documents":25',
    '"monthly_documents":100',
    '"monthly_documents":500',
  ]) assert.ok(migration.includes(value), value);
});

test('platform dashboard exposes aggregate metrics and limited business listing', () => {
  assert.ok(migration.includes('app_private.platform_dashboard_summary()'));
  assert.ok(migration.includes('public.platform_dashboard_summary()'));
  assert.ok(migration.includes('app_private.list_platform_businesses('));
  assert.ok(migration.includes('greatest(1, least(coalesce(p_limit, 50), 100))'));
  assert.ok(migration.includes('revoke all on function public.list_platform_businesses(integer, integer) from public, anon'));
});

test('initial admin grant resolves by email and does not hardcode a generated UUID', () => {
  assert.ok(migration.includes("where lower(u.email) = lower('mwanginewton107@gmail.com')"));
  assert.ok(!migration.includes('e8579068-5c22-48cb-a256-f93dd166d024'));
});


test('existing document and feedback policies are indexed and avoid per-row auth lookups', () => {
  for (const index of [
    'business_documents_uploaded_by_idx',
    'business_feedback_business_id_idx',
    'business_feedback_submitted_by_idx',
  ]) assert.ok(migration.includes(index), index);
  assert.ok(migration.includes('uploaded_by = (select auth.uid())'));
  assert.ok(migration.includes('submitted_by = (select auth.uid())'));
});
