import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [app, main, polish, html] = await Promise.all([
  read('../src/App.tsx'),
  read('../src/main.tsx'),
  read('../src/content-polish.css'),
  read('../index.html'),
]);

test('product copy uses consistent, owner-friendly navigation terms', () => {
  assert.match(app, /label: 'Payments'/);
  assert.doesNotMatch(app, /label: 'Money'/);
  assert.match(app, /<PageHeader title="Stock" description="See what is on hand, what is moving and what needs reordering."/);
});

test('public product copy is concise and accurately describes the demo', () => {
  assert.match(app, /Sales, stock and cash\. One connected business record\./);
  assert.match(app, /Record what you sell, what customers pay, what you spend and what remains in stock\./);
  assert.doesNotMatch(app, /Explore a sample Kenyan shop|No account needed|Changes reset when you leave/);
  assert.match(app, /Changes are temporary and reset when you exit./);
  assert.match(app, /M-Pesa entries are recorded manually/);
  assert.doesNotMatch(app, /Product information is subject to change as integrations are completed/);
});

test('typography and reading-rhythm polish is loaded after the existing design layers', () => {
  assert.ok(main.indexOf("import './content-polish.css'") > main.indexOf("import './exhibition-polish.css'"));
  assert.match(polish, /font-family: 'DM Sans', system-ui, sans-serif !important/);
  assert.match(polish, /max-width: var\(--reading-measure\)/);
  assert.match(html, /family=DM\+Sans/);
});

test('search and social metadata describe the actual Hesabu product', () => {
  assert.match(html, /Hesabu \| Business records for Kenyan SMEs/);
  assert.match(html, /Hesabu helps Kenyan SMEs connect sales/);
});

test('business administration keeps the main actions concise and avoids repeated role copy', () => {
  const start = app.indexOf('function SettingsPage');
  const end = app.indexOf('\\nfunction ', start + 10);
  const settings = app.slice(start, end);
  assert.match(settings, /Invite staff with their own sign-in/);
  assert.match(settings, /invitation expires in 7 days/);
  assert.doesNotMatch(settings, /team-role-grid|permissions are enforced by the database/i);
  assert.ok(settings.includes('Hesabu opens WhatsApp with the summary. Review it and press Send.'));
  assert.doesNotMatch(settings, /Scheduled automatic delivery is coming soon\\. Manual click-to-chat sharing is available/);
});
