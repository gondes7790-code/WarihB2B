import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { resetShellCache } from '../worker/public.ts';

const ORIGIN = 'https://warihkarya.com'; const ADMIN = 'admin@warihkarya.com'; const TODAY = new Date().toISOString().slice(0, 10);
const home = '<html><head><link rel="stylesheet" href="/assets/app.css"></head><body><div id="root"><a class="skip-link" href="#main">Skip</a><header class="site-header">HEADER</header><main id="main"></main><footer class="site-footer">FOOTER</footer></div></body></html>';
const ASSETS = { fetch: async (req) => { const p = new URL(typeof req === 'string' ? req : req.url).pathname;
  if (p === '/') return new Response(home, { headers: { 'Content-Type': 'text/html' } });
  if (p === '/admin/') return new Response('<html>ADMIN SCREEN</html>', { headers: { 'Content-Type': 'text/html' } });
  if (p === '/sitemap.xml') return new Response('<urlset></urlset>');
  return new Response('nf', { status: 404 }); } };
function setup(email = ADMIN) {
  resetShellCache(); const env = { DB: makeD1(), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN }; let who = email;
  const app = createHandler(async () => (who ? { email: who } : null));
  const call = (method, path, body) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { call, as: (e) => { who = e; } };
}
const vendor = async (call, slug, summary = 'Facts only.') => {
  const v = await (await call('POST', '/api/admin/vendors', { slug, name: slug.toUpperCase(), website_url: `https://${slug}.example.com`, summary })).json();
  await call('POST', `/api/admin/vendors/${v.id}/status`, { status: 'published' });
  await call('POST', `/api/admin/vendors/${v.id}/pricing`, { plan_name: 'Pro', price_amount: '12.50', currency: 'USD', billing_period: 'month', unit: 'per user', source_url: `https://${slug}.example.com/pricing`, verified_at: TODAY }); return v;
};

test('admin screens: 401 without session, 403 for another email, files only for the admin, noindex, no POST', async () => {
  const { call, as } = setup();
  as(null); assert.equal((await call('GET', '/admin/')).status, 401);
  as('x@evil.com'); assert.equal((await call('GET', '/admin/')).status, 403);
  as(ADMIN); const r = await call('GET', '/admin/'); assert.equal(r.status, 200); assert.match(await r.text(), /ADMIN SCREEN/);
  assert.match(r.headers.get('X-Robots-Tag'), /noindex/); assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.equal((await call('POST', '/admin/')).status, 405);
  const red = await call('GET', '/admin'); assert.equal(red.status, 301); assert.equal(red.headers.get('Location'), ORIGIN + '/admin/');
  assert.match(await (await call('GET', '/robots.txt')).text(), /Disallow: \/admin\//);
});

test('vendor pages: drafts 404, published page shows sourced pricing, escapes content, no ratings', async () => {
  const { call, as } = setup(); const v = await vendor(call, 'alpha', '<script>alert(1)</script> Fact summary');
  const d = await (await call('POST', '/api/admin/vendors', { slug: 'draft-co', name: 'Draft', website_url: 'https://d.example.com', summary: 's' })).json(); assert.ok(d.id);
  as(null);
  assert.equal((await call('GET', '/vendors/draft-co/')).status, 404);
  const r = await call('GET', '/vendors/alpha/'); assert.equal(r.status, 200); const html = await r.text();
  assert.match(html, /USD 12\.50 per user/); assert.match(html, /alpha\.example\.com\/pricing/); assert.match(html, new RegExp(TODAY));
  assert.match(html, /&lt;script&gt;/); assert.ok(!/<script>alert/.test(html)); assert.match(html, /rel="noopener noreferrer nofollow"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/warihkarya\.com\/vendors\/alpha\/">/); assert.match(html, /BreadcrumbList/);
  assert.ok(!/rating|"Review"|"Product"|aggregateRating/i.test(html));
  assert.equal((await call('GET', '/vendors/alpha')).status, 301);
  const idx = await (await call('GET', '/vendors/')).text(); assert.match(idx, /ALPHA/); assert.ok(!idx.includes('draft-co'));
});

test('comparison pages: published table with sources, hidden when a vendor is unpublished, in sitemap', async () => {
  const { call, as } = setup(); const a = await vendor(call, 'alpha'); const b = await vendor(call, 'bravo');
  const c = await (await call('POST', '/api/admin/comparisons', { slug: 'alpha-vs-bravo', title: 'Alpha vs Bravo', summary: 'Side by side.', methodology: 'Read vendor docs.' })).json();
  await call('POST', `/api/admin/comparisons/${c.id}/criteria`, { label: 'SSO' });
  const d1 = await (await call('POST', `/api/admin/comparisons/${c.id}/items`, { vendor_id: a.id })).json();
  const d2 = await (await call('POST', `/api/admin/comparisons/${c.id}/items`, { vendor_id: b.id })).json();
  for (const it of d2.items) await call('PUT', `/api/admin/comparisons/${c.id}/cells`, { item_id: it.id, criterion_id: d2.criteria[0].id, value: `Value for ${it.vendor_name}`, source_url: `https://${it.vendor_slug}.example.com/docs`, verified_at: TODAY });
  as(null); assert.equal((await call('GET', '/compare/alpha-vs-bravo/')).status, 404); as(ADMIN);
  assert.equal((await call('POST', `/api/admin/comparisons/${c.id}/status`, { status: 'published' })).status, 200); as(null);
  const html = await (await call('GET', '/compare/alpha-vs-bravo/')).text();
  assert.match(html, /Value for ALPHA/); assert.match(html, /Value for BRAVO/); assert.match(html, /bravo\.example\.com\/docs/); assert.match(html, /can change/); assert.match(html, /Methodology/); assert.match(html, /<th scope="row">SSO<\/th>/);
  assert.ok(!/rating|score|rank|winner|best/i.test(html.replace(/<link[^>]*>/g, '')));
  const sm = await (await call('GET', '/sitemap.xml')).text(); assert.match(sm, /\/compare\/alpha-vs-bravo\//); assert.match(sm, /\/vendors\/alpha\//);
  as(ADMIN); await call('POST', `/api/admin/vendors/${b.id}/status`, { status: 'draft' }); as(null);
  assert.equal((await call('GET', '/compare/alpha-vs-bravo/')).status, 404);
  assert.ok(!(await (await call('GET', '/sitemap.xml')).text()).includes('/vendors/bravo/'));
});

test('empty directories render an honest empty state and are not indexable', async () => {
  const { call } = setup(); for (const p of ['/vendors/', '/compare/']) { const h = await (await call('GET', p)).text(); assert.match(h, /No (vendors|comparisons) have been published yet/); assert.match(h, /noindex/); }
});
