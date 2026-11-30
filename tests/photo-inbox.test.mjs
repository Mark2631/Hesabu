import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const photo = readFileSync(new URL('../src/PhotoInbox.tsx', import.meta.url), 'utf8');
const supabase = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../MVP/supabase/migrations/202611300001_business_photo_inbox.sql', import.meta.url), 'utf8');

test('photo capture is available only inside a signed-in business overview', () => {
  assert.match(app, /active === 'overview' && cloudAccount && <PhotoInbox businessId=\{cloudAccount\.business\.id\}/);
});

test('photo capture supports phone camera, image preview and a small upload limit', () => {
  assert.match(photo, /capture="environment"/);
  assert.match(photo, /URL\.createObjectURL/);
  assert.match(photo, /8 \* 1024 \* 1024/);
  assert.match(photo, /Take photo or choose image/);
});

test('photo uploads are stored privately and linked to the active business', () => {
  assert.match(supabase, /BUSINESS_PHOTO_BUCKET = 'business-photos'/);
  assert.match(supabase, /business_id: input\.businessId/);
  assert.match(supabase, /uploaded_by: current\.user\.id/);
  assert.match(migration, /public = false/);
  assert.match(migration, /app_private\.is_business_member/);
  assert.match(migration, /storage\.foldername\(name\)/);
});

test('photo records remain awaiting review until an explicit workflow is implemented', () => {
  assert.match(supabase, /processing_status: 'awaiting_review'/);
  assert.match(photo, /Awaiting review/);
  assert.doesNotMatch(photo, /AI extracted|Automatically recorded/);
});
