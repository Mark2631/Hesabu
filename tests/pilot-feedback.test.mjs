import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const component = readFileSync(new URL('../src/PilotFeedback.tsx', import.meta.url), 'utf8');
const supabase = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../MVP/supabase/migrations/202611300001_business_photo_inbox.sql', import.meta.url), 'utf8');

test('pilot feedback is available in the signed-in business overview', () => {
  assert.match(app, /active === 'overview' && cloudAccount && <PilotFeedback businessId=/);
});

test('feedback has concise categories, validation and a sent state', () => {
  assert.match(component, /Something is not working/);
  assert.match(component, /Something is confusing/);
  assert.match(component, /message\.trim\(\)\.length < 8/);
  assert.match(component, /Feedback received/);
});

test('feedback is linked to the authenticated member and active business', () => {
  assert.match(supabase, /export async function submitBusinessFeedback/);
  assert.match(supabase, /submitted_by: current\.user\.id/);
  assert.match(supabase, /business_id: input\.businessId/);
  assert.match(migration, /app_private\.is_business_member\(business_id\)/);
  assert.match(migration, /grant insert on public\.business_feedback to authenticated/);
});
