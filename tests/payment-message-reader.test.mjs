import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const reader = readFileSync(new URL('../src/PaymentMessageReader.tsx', import.meta.url), 'utf8');
const client = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
const edge = readFileSync(new URL('../supabase/functions/parse-payment-message/index.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('payment message reader is available only inside an authenticated business workspace', () => {
  assert.match(app, /active === 'overview' && cloudAccount && <PaymentMessageReader businessId=\{cloudAccount\.business\.id\}/);
});

test('payment message extraction is authenticated and business-membership scoped', () => {
  assert.match(client, /functions\/v1\/parse-payment-message/);
  assert.match(edge, /auth\/v1\/user/);
  assert.match(edge, /business_members/);
  assert.match(edge, /status: "eq\.active"/);
});

test('payment message reader checks duplicates and only confirms incoming receipts', () => {
  assert.match(edge, /provider_reference/);
  assert.match(edge, /unmatched_receipts/);
  assert.match(reader, /duplicate/);
  assert.match(reader, /transactionType !== 'incoming'/);
  assert.match(reader, /postCloudUnmatchedReceipt/);
});

test('AI payment extraction never writes directly to the payments or invoice ledger', () => {
  assert.doesNotMatch(edge, /\.from\(['"]payments['"]\)\.insert/);
  assert.doesNotMatch(edge, /\.from\(['"]invoices['"]\)\.insert/);
  assert.match(reader, /Confirm and add to receipts/);
});
