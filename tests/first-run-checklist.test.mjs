import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/finance-app.css', import.meta.url), 'utf8');

test('first-run checklist is restricted to business owners and managers', () => {
  assert.match(app, /role === 'Owner' \|\| role === 'Manager' \? \[/);
  assert.match(app, /const setupTasks = role === 'Owner' \|\| role === 'Manager'/);
});

test('first-run checklist reflects persisted business records, not demo counters', () => {
  assert.match(app, /complete: data\.products\.length > 0/);
  assert.match(app, /complete: postedInvoices\.length > 0/);
  assert.match(app, /complete: data\.expenses\.length > 0/);
  assert.match(app, /remainingSetupTasks\.length > 0/);
});

test('checklist actions use existing product, sale and expense workflows', () => {
  assert.match(app, /run: onCreateProduct/);
  assert.match(app, /run: data\.products\.length \? onCreateSale : onCreateProduct/);
  assert.match(app, /run: onRecordExpense/);
  assert.match(app, /task\.run/);
});

test('first-run checklist has responsive light and dark styles', () => {
  assert.match(styles, /\.workspace-setup/);
  assert.match(styles, /\.theme-dark \.workspace-setup/);
  assert.match(styles, /@media\(max-width:560px\)/);
});
