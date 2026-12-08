import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { resetShellCache } from '../worker/public.ts';
import { checkRelease, stripJsonc } from '../scripts/check-release.mjs';

const ORIGIN = 'https://warihkarya.com'; const ADMIN = 'admin@warihkarya.com';
const page = '<html><head><link rel="stylesheet" href="/a.css"></head><body><div id="root"><a class="skip-link" href="#main">S</a><header class="site-header">H</header><main id="main"></main><footer class="site-footer">F</footer></div></body></html>';
const ASSETS = { fetch: async (req) => { const p = new URL(typeof req === 'string' ? req : req.url).pathname;
  if (p === '/' || p === '/cost-guides/') return new Response(page, { headers: { 'Content-Type': 'text/html' } });
  if (p === '/sitemap.xml') return new Response('<urlset></urlset>');
  return new Response('nf', { status: 404 }); } };
function setup() {
  resetShellCache();
  const env = { DB: makeD1(), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN };
  const app = createHandler(async () => ({ email: ADMIN }));
  const call = (method, path, body) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { call };
}
const art = (o = {}) => ({ pillar: 'cost-guides', slug: 'x-guide', title: 'Guide', summary: 'Summary text.', body_md: '## A\n\nBody text that is long enough to pass the fifty character minimum rule.', seo_description: 'desc', verified_at: '2026-12-01', ...o });

test('verified_at must be a real calendar date, so a page can never 500 on it', async () => {
  const t = setup();
  for (const bad of ['2026-13-45', '2026-02-31', '2026-00-10']) assert.equal((await t.call('POST', '/api/admin/articles', art({ verified_at: bad }))).status, 422, bad);
  const ok = await t.call('POST', '/api/admin/articles', art()); assert.equal(ok.status, 201);
  const a = await ok.json();
  assert.equal((await t.call('PUT', `/api/admin/articles/${a.id}`, { verified_at: '2026-99-99' })).status, 422);
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' })).status, 200);
  assert.equal((await t.call('GET', '/cost-guides/x-guide/')).status, 200);
  assert.equal((await t.call('GET', `/preview/${a.id}`)).status, 200);
});

test('"$&", "$$" and "$\'" in titles and summaries are rendered literally on hub pages', async () => {
  const t = setup();
  const a = await (await t.call('POST', '/api/admin/articles', art({ title: "Costs $& more $$ and $' end", summary: 'Save $$ now' }))).json();
  assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' })).status, 200);
  const html = await (await t.call('GET', '/cost-guides/')).text();
  assert.match(html, /<h3>Costs \$&amp; more \$\$ and \$&#39; end<\/h3>/);
  assert.match(html, /<p>Save \$\$ now<\/p>/);
  assert.equal(html.match(/<\/main>/g).length, 1, 'no duplicated </main>');
});

test('the shipped wrangler.jsonc has no side door and has a production route (only placeholders remain)', () => {
  const wrangler = JSON.parse(stripJsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')));
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  for (const target of ['production', 'staging']) {
    const errs = checkRelease({ wrangler, pkg, target });
    assert.ok(!errs.some((e) => /workers_dev|preview_urls|route/i.test(e)), `${target}: ${errs.join('; ')}`);
    assert.ok(errs.some((e) => /placeholder/i.test(e)), `${target} must still fail on placeholders`);
  }
});

test('App.tsx never reads event.currentTarget inside a setState updater (it is null by then and unmounts the page)', () => {
  const src = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const bad = src.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /set[A-Z]\w*\(\s*\(?\w+\)?\s*=>[^;]*\b(?:e|event)\.(?:currentTarget|target)\b/.test(l) || /set[A-Z]\w*\(\s*\(?\w+\)?\s*=>[^;]*\.map\([^;]*\b(?:e|event)\.currentTarget\b/.test(l));
  assert.deepEqual(bad, [], `read the value before calling setState: ${JSON.stringify(bad)}`);
});
