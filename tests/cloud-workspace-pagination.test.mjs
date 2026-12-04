import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(resolve(root, 'src/lib/supabase.ts'), 'utf8');
const start = source.indexOf('async function businessRows');
const end = source.indexOf('\nasync function rpc', start);
const helper = source.slice(start, end);

test('workspace table reads use stable 500-row pages rather than PostgREST default truncation', () => {
  assert.ok(helper.includes('const pageSize = 500'));
  assert.ok(helper.includes("query.set('limit', String(pageSize))"));
  assert.ok(helper.includes("query.set('offset', String(offset))"));
  assert.ok(helper.includes("order ? order + ',id.asc' : 'id.asc'"));
  assert.ok(helper.includes('if (page.length < pageSize) break'));
  assert.ok(helper.includes('rows.push(...page)'));
});
