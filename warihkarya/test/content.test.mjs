import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { resetShellCache } from '../worker/public.ts';

const ORIGIN = 'https://warihkarya.com'; const ADMIN = 'admin@warihkarya.com';
const homeHtml = `<html><head><link rel="stylesheet" href="/assets/app.css"></head><body><div id="root"><a class="skip-link" href="#main">Skip</a><header class="site-header">HEADER</header><main id="main"></main><footer class="site-footer">FOOTER</footer></div></body></html>`;
const ASSETS = { fetch: async (req) => { const p = new URL(typeof req === 'string' ? req : req.url).pathname;
  if (p === '/') return new Response(homeHtml, { headers: { 'Content-Type': 'text/html' } });
  if (p === '/sitemap.xml') return new Response('<urlset></urlset>');
  return new Response('nf', { status: 404 }); } };
const fakeR2 = () => { const m = new Map(); return { m,
  put: async (k, v, o) => { m.set(k, { bytes: new Uint8Array(v), type: o?.httpMetadata?.contentType }); },
  get: async (k) => (m.has(k) ? { body: new Blob([m.get(k).bytes]).stream(), httpEtag: '"e1"' } : null),
  delete: async (k) => { m.delete(k); } }; };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function setup({ r2 = true, email = ADMIN } = {}) {
  resetShellCache();
  const env = { DB: makeD1(), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN, MEDIA: r2 ? fakeR2() : undefined };
  let who = email;
  const app = createHandler(async () => (who ? { email: who } : null));
  const call = (method, path, body, headers = {}) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  const raw = (path, bytes, headers = {}) => app.fetch(new Request(ORIGIN + path, { method: 'POST', headers: { Origin: ORIGIN, ...headers }, body: bytes }), env);
  const j = async (p) => (await p).json();
  return { env, call, raw, j, as: (e) => { who = e; } };
}
const TODAY = new Date().toISOString().slice(0, 10);
const article = (over = {}) => ({ pillar: 'cost-guides', slug: 'erp-tco', title: 'ERP TCO guide', summary: 'How to structure ERP total cost.', body_md: '## Costs\n\nList **one-time** and recurring costs here, with sources and dates.\n\n- License\n- Training', seo_description: 'Structure ERP total cost of ownership.', verified_at: '2026-12-02', ...over });
const price = (over = {}) => ({ plan_name: 'Team', price_amount: '12.50', currency: 'USD', billing_period: 'month', unit: 'per user', source_url: 'https://vendor.example/pricing', verified_at: TODAY, ...over });

// ---------- taxonomy + authors ----------
test('taxonomy CRUD for categories, tags, industries; validation, duplicates, auth', async () => {
  const t = setup();
  for (const kind of ['categories', 'tags', 'industries']) {
    const c = await t.call('POST', `/api/admin/${kind}`, { slug: 'erp', name: 'ERP' }); assert.equal(c.status, 201);
    const row = await c.json(); assert.equal(row.description, '');
    assert.equal((await t.call('POST', `/api/admin/${kind}`, { slug: 'erp', name: 'Other' })).status, 409);
    assert.equal((await t.call('POST', `/api/admin/${kind}`, { slug: 'Bad Slug', name: 'x' })).status, 422);
    assert.equal((await t.call('POST', `/api/admin/${kind}`, { slug: 'ok', name: '' })).status, 422);
    const u = await t.call('PUT', `/api/admin/${kind}/${row.id}`, { name: 'ERP systems', description: 'About ERP' });
    assert.equal(u.status, 200); const ur = await u.json(); assert.equal(ur.name, 'ERP systems'); assert.equal(ur.slug, 'erp');
    assert.equal((await t.j(t.call('GET', `/api/admin/${kind}`))).items.length, 1);
    assert.equal((await t.call('DELETE', `/api/admin/${kind}/${row.id}`)).status, 200);
    assert.equal((await t.call('GET', `/api/admin/${kind}/${row.id}`)).status, 404);
  }
  t.as('intruder@example.com'); assert.equal((await t.call('GET', '/api/admin/tags')).status, 403);
  t.as(null); assert.equal((await t.call('GET', '/api/admin/authors')).status, 401);
  t.as(ADMIN); assert.equal((await t.call('POST', '/api/admin/tags', { slug: 'a', name: 'A' }, { Origin: 'https://evil.example' })).status, 403);
});

test('authors: create, update, default author protected, in-use author cannot be deleted', async () => {
  const t = setup();
  const a = await t.j(t.call('POST', '/api/admin/authors', { name: 'Sari Dewi', bio: 'Procurement analyst' }));
  assert.equal((await t.call('PUT', `/api/admin/authors/${a.id}`, { bio: 'Updated' })).status, 200);
  assert.equal((await t.call('DELETE', '/api/admin/authors/editorial-team')).status, 409);
  const art = await t.j(t.call('POST', '/api/admin/articles', article({ author_id: a.id })));
  assert.equal(art.author_id, a.id);
  const blocked = await t.call('DELETE', `/api/admin/authors/${a.id}`); assert.equal(blocked.status, 409); assert.equal((await blocked.json()).error, 'in_use');
  await t.call('DELETE', `/api/admin/articles/${art.id}`);            // soft delete frees the author
  assert.equal((await t.call('DELETE', `/api/admin/authors/${a.id}`)).status, 200);
  assert.equal(t.env.DB.raw.prepare('SELECT author_id FROM articles').get().author_id, 'editorial-team');
});

test('articles link to category, industry, tags; unknown refs rejected; JSON-LD and revisions carry them', async () => {
  const t = setup();
  const cat = await t.j(t.call('POST', '/api/admin/categories', { slug: 'erp', name: 'ERP' }));
  const ind = await t.j(t.call('POST', '/api/admin/industries', { slug: 'retail', name: 'Retail' }));
  const t1 = await t.j(t.call('POST', '/api/admin/tags', { slug: 'tco', name: 'TCO' }));
  const t2 = await t.j(t.call('POST', '/api/admin/tags', { slug: 'budget', name: 'Budget' }));
  assert.equal((await t.call('POST', '/api/admin/articles', article({ category_id: '00000000-0000-0000-0000-000000000000' }))).status, 422);
  assert.equal((await t.call('POST', '/api/admin/articles', article({ tag_ids: [t1.id, '00000000-0000-0000-0000-000000000000'] }))).status, 422);
  assert.equal((await t.call('POST', '/api/admin/articles', article({ tag_ids: [t1.id, t1.id] }))).status, 422);
  const a = await t.j(t.call('POST', '/api/admin/articles', article({ category_id: cat.id, industry_id: ind.id, tag_ids: [t1.id, t2.id] })));
  assert.deepEqual(a.tag_ids.sort(), [t1.id, t2.id].sort());
  const got = await t.j(t.call('GET', `/api/admin/articles/${a.id}`)); assert.equal(got.category_id, cat.id);
  const upd = await t.j(t.call('PUT', `/api/admin/articles/${a.id}`, { tag_ids: [t2.id], industry_id: null }));
  assert.deepEqual(upd.tag_ids, [t2.id]); assert.equal(upd.industry_id, null);
  const revs = (await t.j(t.call('GET', `/api/admin/articles/${a.id}/revisions`))).items;
  assert.deepEqual(JSON.parse(revs[0].snapshot).tag_ids, [t2.id]);
  await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' });
  const html = await (await t.call('GET', '/cost-guides/erp-tco/')).text();
  assert.match(html, /"articleSection":"ERP"/); assert.match(html, /"keywords":"Budget"/);
  // live article blocks category delete; deleting a tag just detaches it
  assert.equal((await t.call('DELETE', `/api/admin/categories/${cat.id}`)).status, 409);
  assert.equal((await t.call('DELETE', `/api/admin/tags/${t2.id}`)).status, 200);
  assert.deepEqual((await t.j(t.call('GET', `/api/admin/articles/${a.id}`))).tag_ids, []);
  await t.call('DELETE', `/api/admin/articles/${a.id}`);
  assert.equal((await t.call('DELETE', `/api/admin/categories/${cat.id}`)).status, 200);
});

// ---------- vendors + pricing ----------
test('pricing requires source and a real, non-future check date; exact decimal amounts', async () => {
  const t = setup();
  const v = await t.j(t.call('POST', '/api/admin/vendors', { slug: 'acme', name: 'Acme ERP' }));
  const P = `/api/admin/vendors/${v.id}/pricing`;
  for (const bad of [price({ source_url: undefined }), price({ source_url: 'javascript:alert(1)' }), price({ verified_at: undefined }), price({ verified_at: '2999-01-01' }), price({ verified_at: '2026-13-45' }),
    price({ price_amount: '12.345' }), price({ price_amount: -1 }), price({ price_amount: 'free' }), price({ currency: 'usd' }), price({ billing_period: 'weekly' }), price({ plan_name: '' })])
    assert.equal((await t.call('POST', P, bad)).status, 422, JSON.stringify(bad));
  const ok = await t.call('POST', P, price()); assert.equal(ok.status, 201); const row = await ok.json(); assert.equal(row.price_amount, '12.50');
  const quote = await t.j(t.call('POST', P, price({ plan_name: 'Enterprise', price_amount: null, billing_period: 'custom' }))); assert.equal(quote.price_amount, null);
  const upd = await t.j(t.call('PUT', `${P}/${row.id}`, { price_amount: 15, verified_at: TODAY })); assert.equal(upd.price_amount, '15');
  assert.equal((await t.call('PUT', `${P}/${row.id}`, { verified_at: '2999-01-01' })).status, 422);
  assert.equal((await t.j(t.call('GET', `/api/admin/vendors/${v.id}`))).pricing.length, 2);
  assert.equal((await t.call('DELETE', `${P}/${quote.id}`)).status, 200);
  assert.equal((await t.j(t.call('GET', P))).items.length, 1);
});

test('vendor workflow: publish rules, public API hides drafts and ids, soft delete', async () => {
  const t = setup();
  assert.equal((await t.call('POST', '/api/admin/vendors', { slug: 'Bad Slug', name: 'x' })).status, 422);
  assert.equal((await t.call('POST', '/api/admin/vendors', { slug: 'acme', name: 'Acme', website_url: 'ftp://x' })).status, 422);
  const v = await t.j(t.call('POST', '/api/admin/vendors', { slug: 'acme', name: 'Acme ERP' }));
  assert.equal((await t.call('POST', '/api/admin/vendors', { slug: 'acme', name: 'Dup' })).status, 409);
  assert.equal((await t.call('POST', `/api/admin/vendors/${v.id}/status`, { status: 'published' })).status, 409); // no summary / website
  await t.call('PUT', `/api/admin/vendors/${v.id}`, { summary: 'Mid-market ERP.', website_url: 'https://acme.example' });
  await t.call('POST', `/api/admin/vendors/${v.id}/pricing`, price());
  assert.equal((await t.call('GET', '/api/vendors/acme')).status, 404);                   // still a draft
  assert.equal((await t.j(t.call('GET', '/api/vendors'))).items.length, 0);
  assert.equal((await t.call('POST', `/api/admin/vendors/${v.id}/status`, { status: 'published' })).status, 200);
  const pub = await t.j(t.call('GET', '/api/vendors/acme'));
  assert.equal(pub.name, 'Acme ERP'); assert.equal(pub.id, undefined); assert.equal(pub.pricing[0].source_url, 'https://vendor.example/pricing'); assert.equal(pub.pricing[0].verified_at, TODAY);
  assert.equal((await t.call('PUT', `/api/admin/vendors/${v.id}`, { website_url: '' })).status, 409); // cannot blank a published vendor
  assert.equal((await t.call('DELETE', `/api/admin/vendors/${v.id}`)).status, 200);
  assert.equal((await t.call('GET', '/api/vendors/acme')).status, 404);
  assert.equal((await t.call('GET', '/api/admin/vendors/' + v.id)).status, 404);
});

// ---------- media (R2) ----------
test('media upload: type, signature, size, auth; public serving; delete rules', async () => {
  const t = setup();
  const up = (bytes, type, extra = {}, q = '?filename=../../logo%20final.png&alt=Company%20logo') => t.raw('/api/admin/media' + q, bytes, { 'Content-Type': type, 'Content-Length': String(bytes.length), ...extra });
  assert.equal((await up(PNG, 'image/svg+xml')).status, 415);
  assert.equal((await up(PNG, 'image/jpeg')).status, 415);                                   // content does not match declared type
  assert.equal((await up(new TextEncoder().encode('<svg onload=alert(1)>'), 'image/png')).status, 415);
  assert.equal((await t.raw('/api/admin/media', PNG, { 'Content-Type': 'image/png', 'Content-Length': String(6 * 1024 * 1024) })).status, 413);
  assert.equal((await t.raw('/api/admin/media', PNG, { 'Content-Type': 'image/png', Origin: 'https://evil.example', 'Content-Length': '12' })).status, 403);
  t.as(null); assert.equal((await up(PNG, 'image/png')).status, 401); t.as(ADMIN);
  const ok = await up(PNG, 'image/png'); assert.equal(ok.status, 201); const m = await ok.json();
  assert.match(m.url, /^\/media\/[0-9a-f-]{36}\.png$/); assert.equal(m.markdown, `![Company logo](${m.url})`);
  assert.equal(t.env.MEDIA.m.size, 1);
  assert.equal(t.env.DB.raw.prepare('SELECT filename FROM media').get().filename, 'logo final.png');   // path stripped
  const pubRes = await t.call('GET', m.url);
  assert.equal(pubRes.status, 200); assert.equal(pubRes.headers.get('Content-Type'), 'image/png'); assert.match(pubRes.headers.get('Cache-Control'), /immutable/); assert.equal(pubRes.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal((await t.call('GET', m.url.replace('.png', '.jpg'))).status, 404);          // extension must match
  // embedded in a live article -> cannot delete; rendered as <figure>
  const a = await t.j(t.call('POST', '/api/admin/articles', article({ body_md: `## Logo\n\nIntro text that is long enough to publish this test article fine.\n\n${m.markdown}\n\n![x](https://evil.example/a.png)` })));
  await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' });
  const html = await (await t.call('GET', '/cost-guides/erp-tco/')).text();
  assert.match(html, new RegExp(`<figure><img src="${m.url.replaceAll('/', '\\/')}" alt="Company logo" loading="lazy"></figure>`)); assert.ok(!/<img[^>]+evil\.example/.test(html));      // a remote image is never rendered as <img>
  assert.equal((await t.call('DELETE', `/api/admin/media/${m.id}`)).status, 409);
  await t.call('DELETE', `/api/admin/articles/${a.id}`);
  assert.equal((await t.call('PUT', `/api/admin/media/${m.id}`, { alt: 'New alt' })).status, 200);
  assert.equal((await t.j(t.call('GET', '/api/admin/media'))).items[0].alt, 'New alt');
  assert.equal((await t.call('DELETE', `/api/admin/media/${m.id}`)).status, 200);
  assert.equal(t.env.MEDIA.m.size, 0); assert.equal((await t.call('GET', m.url)).status, 404);
});

test('media upload without an R2 binding fails closed with 503', async () => {
  const t = setup({ r2: false });
  assert.equal((await t.raw('/api/admin/media', PNG, { 'Content-Type': 'image/png', 'Content-Length': '12' })).status, 503);
});

// ---------- search ----------
test('search: published content only, title ranks first, wildcards are literal, input bounds', async () => {
  const t = setup();
  const mk = async (slug, title, summary, body, publish = true) => { const a = await t.j(t.call('POST', '/api/admin/articles', article({ slug, title, summary, body_md: body }))); if (publish) await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' }); return a; };
  const long = 'Long enough body text for publishing. '.repeat(3);
  await mk('body-hit', 'Unrelated title', 'Plain summary', long + 'mentions payroll once');
  await mk('title-hit', 'Payroll software guide', 'Plain summary', long);
  await mk('draft-hit', 'Payroll draft', 'Plain summary', long, false);
  await mk('pct', '100% uptime', 'Plain summary', long);
  const r = await t.j(t.call('GET', '/api/search?q=payroll'));
  assert.deepEqual(r.articles.map((a) => a.slug), ['title-hit', 'body-hit']); assert.equal(r.articles[0].url, '/cost-guides/title-hit/');
  assert.equal((await t.j(t.call('GET', '/api/search?q=100%25'))).articles.length, 1);      // literal percent sign
  assert.equal((await t.j(t.call('GET', '/api/search?q=e%25'))).articles.length, 0);         // "%" is not a wildcard
  assert.equal((await t.j(t.call('GET', '/api/search?q=u_'))).articles.length, 0);           // "_" is not a wildcard
  assert.equal((await t.call('GET', '/api/search?q=a')).status, 400);
  assert.equal((await t.call('GET', '/api/search?q=' + 'x'.repeat(81))).status, 400);
  assert.equal((await t.call('GET', '/api/search')).status, 400);
  assert.equal((await t.call('POST', '/api/search', { q: 'payroll' })).status, 404);
  const v = await t.j(t.call('POST', '/api/admin/vendors', { slug: 'paycorp', name: 'PayCorp payroll', summary: 'Payroll vendor.', website_url: 'https://paycorp.example' }));
  assert.equal((await t.j(t.call('GET', '/api/search?q=payroll'))).vendors.length, 0);       // draft vendor hidden
  await t.call('POST', `/api/admin/vendors/${v.id}/status`, { status: 'published' });
  assert.equal((await t.j(t.call('GET', '/api/search?q=payroll'))).vendors[0].slug, 'paycorp');
});

test('migration 0002 enforces constraints', async () => {
  const db = makeD1().raw;
  assert.throws(() => db.prepare("INSERT INTO vendor_pricing (id,vendor_id,plan_name,currency,billing_period,source_url,verified_at) VALUES ('1','nope','p','USD','month','https://x.y','2026-01-01')").run()); // FK
  assert.throws(() => db.prepare("INSERT INTO media (id,object_key,filename,content_type,size,created_by) VALUES ('1','k','f','image/svg+xml',1,'a')").run());
  assert.throws(() => db.prepare("INSERT INTO vendors (id,slug,name,status) VALUES ('1','s','n','live')").run());
});
