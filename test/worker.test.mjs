import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { resetShellCache } from '../worker/public.ts';

const ORIGIN = 'https://warihkarya.com';
const ADMIN = 'admin@warihkarya.com';
const homeHtml = `<html><head><link rel="stylesheet" href="/assets/app.css"></head><body><div id="root"><a class="skip-link" href="#main">Skip</a><header class="site-header">HEADER</header><main id="main"></main><footer class="site-footer">FOOTER</footer></div></body></html>`;
const ASSETS = { fetch: async (req) => { const p = new URL(typeof req === 'string' ? req : req.url).pathname;
  if (p === '/') return new Response(homeHtml, { headers: { 'Content-Type': 'text/html' } });
  if (p === '/sitemap.xml') return new Response('<?xml version="1.0"?><urlset><url><loc>https://warihkarya.com/</loc></url></urlset>');
  if (p === '/cost-guides/') return new Response('<html><body><main>STATIC HUB</main></body></html>', { headers: { 'Content-Type': 'text/html' } });
  if (p === '/cost-guides/roi-guides/') return new Response('STATIC PAGE');
  return new Response('nf', { status: 404 }); } };

function setup(sessionEmail = ADMIN) {
  resetShellCache();
  const env = { DB: makeD1(), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN };
  let email = sessionEmail;
  const app = createHandler(async (req) => (req.headers.get('x-test-auth') === 'none' || !email ? null : { email }));
  const call = (method, path, body, headers = {}) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { env, call, setEmail: (e) => { email = e; } };
}
const good = { pillar: 'cost-guides', slug: 'erp-tco', title: 'ERP TCO guide', summary: 'How to structure ERP total cost.', body_md: '## Costs\n\nList **one-time** and recurring costs here, with sources and dates.\n\n- License\n- Training', seo_description: 'Structure ERP total cost of ownership.', verified_at: '2026-12-02' };

test('admin endpoints: 401 without session, 403 for non-allowlisted email, 403 for cross-origin write', async () => {
  const t = setup();
  assert.equal((await t.call('GET', '/api/admin/articles', null, { 'x-test-auth': 'none' })).status, 401);
  t.setEmail('intruder@example.com');
  assert.equal((await t.call('GET', '/api/admin/articles')).status, 403);
  t.setEmail(ADMIN);
  assert.equal((await t.call('POST', '/api/admin/articles', good, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await t.call('POST', '/api/admin/articles', good, { Origin: '' })).status, 403);
  assert.equal((await t.call('GET', '/preview/abcdefgh1', null, { 'x-test-auth': 'none' })).status, 401);
});

test('create validates input: bad slug, missing title, unknown pillar, non-JSON', async () => {
  const t = setup();
  for (const bad of [{ ...good, slug: 'Bad Slug' }, { ...good, title: '' }, { ...good, pillar: 'blog' }, { ...good, verified_at: '02/12/2026' }]) {
    assert.equal((await t.call('POST', '/api/admin/articles', bad)).status, 422);
  }
  const res = await setup().call('POST', '/api/admin/articles', null, { 'Content-Type': 'text/plain' });
  assert.equal(res.status, 400);
});

test('duplicate slug in same pillar returns 409; same slug in another pillar is allowed', async () => {
  const t = setup();
  assert.equal((await t.call('POST', '/api/admin/articles', good)).status, 201);
  assert.equal((await t.call('POST', '/api/admin/articles', good)).status, 409);
  assert.equal((await t.call('POST', '/api/admin/articles', { ...good, pillar: 'industries' })).status, 201);
});

test('draft is invisible to the public and absent from the sitemap; preview works for admin only', async () => {
  const t = setup();
  const a = await (await t.call('POST', '/api/admin/articles', good)).json();
  const pub = await t.call('GET', '/cost-guides/erp-tco/');
  assert.equal(pub.status, 404);
  assert.ok(!(await (await t.call('GET', '/sitemap.xml')).text()).includes('erp-tco'));
  const prev = await t.call('GET', `/preview/${a.id}`);
  assert.equal(prev.status, 200);
  const html = await prev.text();
  assert.match(html, /noindex/); assert.doesNotMatch(html, /rel="canonical"/); assert.match(html, /Preview/);
  assert.match(prev.headers.get('Cache-Control'), /no-store/);
});

test('workflow: publish rules, transitions, public SSR page with SEO, sitemap', async () => {
  const t = setup();
  const incomplete = await (await t.call('POST', '/api/admin/articles', { pillar: 'cost-guides', slug: 'thin', title: 'Thin' })).json();
  const bad = await t.call('POST', `/api/admin/articles/${incomplete.id}/status`, { status: 'published' });
  assert.equal(bad.status, 409);
  assert.ok((await bad.json()).details.length >= 3);
  const a = await (await t.call('POST', '/api/admin/articles', good)).json();
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'in_review' })).status, 200);
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' })).status, 200);
  const res = await t.call('GET', '/cost-guides/erp-tco/');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<title>ERP TCO guide \| WarihKarya<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/warihkarya.com\/cost-guides\/erp-tco\/">/);
  assert.match(html, /"@type":"Article"/); assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /HEADER/); assert.match(html, /\/assets\/app\.css/); assert.match(html, /<h2 id="costs">Costs<\/h2>/); assert.match(html, /<li>License<\/li>/);
  assert.equal((await res).headers.get('X-Frame-Options'), 'DENY');
  assert.match(res.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.match(await (await t.call('GET', '/sitemap.xml')).text(), /cost-guides\/erp-tco\/<\/loc><lastmod>2026-12-02/);
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'in_review' })).status, 409);
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'draft' })).status, 200);
  assert.equal((await t.call('GET', '/cost-guides/erp-tco/')).status, 404);
});

test('stored XSS is neutralised in body, title, summary, and links', async () => {
  const t = setup();
  const evil = { ...good, slug: 'xss', title: '<img src=x onerror=alert(1)>', summary: '<script>alert(2)</script>', body_md: '## <b>h</b>\n\n[x](javascript:alert(3)) [ok](https://example.com/?a=1&b=2) <script>alert(4)</script> **<i>b</i>**\n\n'.padEnd(80, 'x') };
  const a = await (await t.call('POST', '/api/admin/articles', evil)).json();
  await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' });
  const html = await (await t.call('GET', '/cost-guides/xss/')).text();
  for (const needle of ['<img src=x', '<script>alert', 'javascript:', '<b>h</b>', '<i>b</i>']) assert.ok(!html.includes(needle), needle);
  assert.match(html, /<a href="https:\/\/example.com\/\?a=1&amp;b=2" rel="noopener noreferrer nofollow">ok<\/a>/);
});

test('revisions and activity log are written; soft delete hides the article', async () => {
  const t = setup();
  const a = await (await t.call('POST', '/api/admin/articles', good)).json();
  await t.call('PUT', `/api/admin/articles/${a.id}`, { title: 'ERP TCO guide v2' });
  const revs = await (await t.call('GET', `/api/admin/articles/${a.id}/revisions`)).json();
  assert.equal(revs.items.length, 2); assert.equal(JSON.parse(revs.items[0].snapshot).title, 'ERP TCO guide v2'); assert.equal(revs.items[0].actor, ADMIN);
  assert.equal((await t.call('DELETE', `/api/admin/articles/${a.id}`)).status, 200);
  assert.equal((await t.call('GET', `/api/admin/articles/${a.id}`)).status, 404);
  const logs = t.env.DB.raw.prepare('SELECT action FROM activity_logs ORDER BY id').all().map((r) => r.action);
  assert.deepEqual(logs, ['article.create', 'article.update', 'article.delete']);
});

test('static pages fall through to assets; hub lists published articles; unknown API is 404 JSON', async () => {
  const t = setup();
  assert.equal(await (await t.call('GET', '/cost-guides/roi-guides/')).text(), 'STATIC PAGE');
  assert.match(await (await t.call('GET', '/cost-guides/')).text(), /STATIC HUB/);
  const a = await (await t.call('POST', '/api/admin/articles', good)).json();
  await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' });
  const hub = await (await t.call('GET', '/cost-guides/')).text();
  assert.match(hub, /STATIC HUB/); assert.match(hub, /href="\/cost-guides\/erp-tco\/"/);
  assert.equal((await t.call('GET', '/api/nope')).status, 404);
  assert.match(await (await t.call('GET', '/robots.txt')).text(), /Disallow: \/api\//);
});

test('migration applies on an empty database and enforces constraints', async () => {
  const db = makeD1().raw;
  assert.throws(() => db.prepare("INSERT INTO articles (id,pillar,slug,title) VALUES ('1','blog','s','t')").run());
  assert.throws(() => db.prepare("INSERT INTO articles (id,pillar,slug,title,status) VALUES ('1','industries','s','t','live')").run());
  assert.equal(db.prepare('SELECT COUNT(*) c FROM authors').get().c, 1);
});
