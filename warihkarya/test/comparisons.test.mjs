import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';

const ORIGIN = 'https://warihkarya.com'; const ADMIN = 'admin@warihkarya.com';
const TODAY = new Date().toISOString().slice(0, 10);
function setup(email = ADMIN) {
  const env = { DB: makeD1(), SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN }; let who = email;
  const app = createHandler(async () => (who ? { email: who } : null));
  const call = (method, path, body, headers = {}) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { env, call, as: (e) => { who = e; } };
}
const mkVendor = async (call, slug, publish = true) => {
  const v = await (await call('POST', '/api/admin/vendors', { slug, name: slug.toUpperCase(), website_url: `https://${slug}.example.com`, summary: 'Facts only.' })).json();
  if (publish) await call('POST', `/api/admin/vendors/${v.id}/status`, { status: 'published' }); return v;
};
async function build(call) {
  const a = await mkVendor(call, 'alpha'); const b = await mkVendor(call, 'bravo');
  const c = await (await call('POST', '/api/admin/comparisons', { slug: 'alpha-vs-bravo', title: 'Alpha vs Bravo', summary: 'Side by side.', methodology: 'Read vendor documentation on the dates shown.' })).json();
  let d = await (await call('POST', `/api/admin/comparisons/${c.id}/criteria`, { label: 'SSO' })).json();
  d = await (await call('POST', `/api/admin/comparisons/${c.id}/items`, { vendor_id: a.id })).json();
  d = await (await call('POST', `/api/admin/comparisons/${c.id}/items`, { vendor_id: b.id })).json();
  return { a, b, c, d };
}
const cell = (call, id, item, crit, over = {}) => call('PUT', `/api/admin/comparisons/${id}/cells`, { item_id: item, criterion_id: crit, value: 'Included on paid plans', source_url: 'https://alpha.example.com/docs', verified_at: TODAY, ...over });

test('admin auth: 401 without session, 403 wrong user or origin; public list is open', async () => {
  const { call, as } = setup();
  as(null); assert.equal((await call('GET', '/api/admin/comparisons')).status, 401);
  as('x@evil.com'); assert.equal((await call('GET', '/api/admin/comparisons')).status, 403);
  as(ADMIN); assert.equal((await call('POST', '/api/admin/comparisons', { slug: 'a-b', title: 'T' }, { Origin: 'https://evil.com' })).status, 403);
  as(null); const r = await call('GET', '/api/comparisons'); assert.equal(r.status, 200); assert.deepEqual((await r.json()).items, []);
});

test('create validates input and rejects duplicate slugs', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/api/admin/comparisons', { slug: 'Bad Slug', title: '' })).status, 422);
  assert.equal((await call('POST', '/api/admin/comparisons', { slug: 'x-vs-y', title: 'X vs Y' })).status, 201);
  assert.equal((await call('POST', '/api/admin/comparisons', { slug: 'x-vs-y', title: 'Again' })).status, 409);
});

test('cells need a source and a real, non-future check date; ids must belong to the comparison', async () => {
  const { call } = setup(); const { c, d } = await build(call);
  const item = d.items[0].id; const crit = d.criteria[0].id;
  assert.equal((await cell(call, c.id, item, crit, { source_url: 'javascript:alert(1)' })).status, 422);
  assert.equal((await cell(call, c.id, item, crit, { source_url: undefined })).status, 422);
  assert.equal((await cell(call, c.id, item, crit, { verified_at: '2999-01-01' })).status, 422);
  assert.equal((await cell(call, c.id, item, crit, { verified_at: 'yesterday' })).status, 422);
  assert.equal((await cell(call, c.id, item, crit, { value: '' })).status, 422);
  assert.equal((await cell(call, c.id, 'no-such-item', crit)).status, 422);
  assert.equal((await cell(call, c.id, item, crit)).status, 200);
  assert.equal((await cell(call, c.id, item, crit, { value: 'Updated value' })).status, 200);
  const g = await (await call('GET', `/api/admin/comparisons/${c.id}`)).json(); assert.equal(g.cells.length, 1); assert.equal(g.cells[0].value, 'Updated value');
});

test('publish gate: needs 2 products, complete sourced table, published vendors, summary and methodology', async () => {
  const { call } = setup(); const { b, c, d } = await build(call);
  const pub = () => call('POST', `/api/admin/comparisons/${c.id}/status`, { status: 'published' });
  let r = await pub(); assert.equal(r.status, 409); assert.match((await r.json()).details.join(), /every product needs a sourced value/);
  await cell(call, c.id, d.items[0].id, d.criteria[0].id); r = await pub(); assert.equal(r.status, 409);
  await cell(call, c.id, d.items[1].id, d.criteria[0].id, { source_url: 'https://bravo.example.com/docs' });
  await call('POST', `/api/admin/vendors/${b.id}/status`, { status: 'draft' });
  r = await pub(); assert.equal(r.status, 409); assert.match((await r.json()).details.join(), /published vendor/);
  await call('POST', `/api/admin/vendors/${b.id}/status`, { status: 'published' });
  assert.equal((await pub()).status, 200);
  const empty = await (await call('POST', '/api/admin/comparisons', { slug: 'empty-one', title: 'Empty' })).json();
  r = await call('POST', `/api/admin/comparisons/${empty.id}/status`, { status: 'published' }); assert.equal(r.status, 409); assert.match((await r.json()).details.join(), /summary.*methodology.*2 products/s);
});

test('public API shows only published comparisons, with sources, dates, disclaimer, and no ids or scores', async () => {
  const { call, as } = setup(); const { a, c, d } = await build(call);
  await cell(call, c.id, d.items[0].id, d.criteria[0].id, { verified_at: '2026-11-01' });
  await cell(call, c.id, d.items[1].id, d.criteria[0].id, { verified_at: '2026-12-01', source_url: 'https://bravo.example.com/docs' });
  as(null); assert.equal((await call('GET', '/api/comparisons/alpha-vs-bravo')).status, 404); // draft
  as(ADMIN); await call('POST', `/api/admin/comparisons/${c.id}/status`, { status: 'published' }); as(null);
  const j = await (await call('GET', '/api/comparisons/alpha-vs-bravo')).json();
  assert.equal(j.checked_at, '2026-11-01'); assert.deepEqual(j.criteria, ['SSO']); assert.equal(j.products.length, 2);
  assert.equal(j.products[0].cells[0].source_url, 'https://alpha.example.com/docs'); assert.match(j.disclaimer, /can change/);
  const text = JSON.stringify(j); assert.ok(!text.includes(c.id) && !text.includes(a.id)); assert.ok(!/rating|score|rank/i.test(text));
  assert.equal((await (await call('GET', '/api/comparisons')).json()).items.length, 1);
  // a vendor pulled back to draft hides the comparison immediately
  as(ADMIN); await call('POST', `/api/admin/vendors/${a.id}/status`, { status: 'draft' }); as(null);
  assert.equal((await call('GET', '/api/comparisons/alpha-vs-bravo')).status, 404);
});

test('published comparison: structure is locked until set to draft; soft delete hides it', async () => {
  const { call, as } = setup(); const { b, c, d } = await build(call);
  await cell(call, c.id, d.items[0].id, d.criteria[0].id); await cell(call, c.id, d.items[1].id, d.criteria[0].id);
  await call('POST', `/api/admin/comparisons/${c.id}/status`, { status: 'published' });
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/criteria`, { label: 'API' })).status, 409);
  assert.equal((await call('DELETE', `/api/admin/comparisons/${c.id}/items/${d.items[0].id}`)).status, 409);
  assert.equal((await call('PUT', `/api/admin/comparisons/${c.id}`, { summary: '', methodology: '' })).status, 409);
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/status`, { status: 'draft' })).status, 200);
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/criteria`, { label: 'API' })).status, 201);
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/criteria`, { label: 'API' })).status, 409);
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/items`, { vendor_id: b.id })).status, 409); // duplicate product
  assert.equal((await call('DELETE', `/api/admin/comparisons/${c.id}`)).status, 200);
  assert.equal((await call('GET', `/api/admin/comparisons/${c.id}`)).status, 404);
  as(null); assert.equal((await call('GET', '/api/comparisons/alpha-vs-bravo')).status, 404);
});

test('migration 0003 enforces constraints and cascades', async () => {
  const db = makeD1().raw;
  db.exec("INSERT INTO vendors (id, slug, name) VALUES ('v1','v1','V1')");
  db.exec("INSERT INTO comparisons (id, slug, title) VALUES ('c1','c1','C1')");
  db.exec("INSERT INTO comparison_items (id, comparison_id, vendor_id, position) VALUES ('i1','c1','v1',1)");
  db.exec("INSERT INTO comparison_criteria (id, comparison_id, label, position) VALUES ('k1','c1','SSO',1)");
  assert.throws(() => db.exec("INSERT INTO comparison_cells (item_id, criterion_id, value, source_url, verified_at) VALUES ('i1','k1','x','ftp://a','2026-12-01')"));
  assert.throws(() => db.exec("INSERT INTO comparison_cells (item_id, criterion_id, value, source_url, verified_at) VALUES ('i1','k1','x','https://a','not-a-date')"));
  assert.throws(() => db.exec("INSERT INTO comparison_items (id, comparison_id, vendor_id, position) VALUES ('i2','c1','nope',2)"));
  db.exec("INSERT INTO comparison_cells (item_id, criterion_id, value, source_url, verified_at) VALUES ('i1','k1','x','https://a','2026-12-01')");
  db.exec("DELETE FROM comparisons WHERE id = 'c1'");
  assert.equal(db.prepare('SELECT COUNT(*) n FROM comparison_cells').get().n, 0);
});
