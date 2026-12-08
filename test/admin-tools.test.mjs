// Admin helpers: the @@ import parser, the Markdown normaliser, editorial checks, the prompt builder, and the new /api/admin tool endpoints.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { renderMarkdown } from '../worker/md.ts';
import { resetShellCache } from '../worker/public.ts';
import * as F from '../public/admin/fields.js';
import * as P from '../public/admin/promptBuilder.js';

const ORIGIN = 'https://warihkarya.com'; const ADMIN = 'admin@warihkarya.com';
const ASSETS = { fetch: async () => new Response('nf', { status: 404 }) };
function setup() {
  resetShellCache(); const env = { DB: makeD1(), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN }; let email = ADMIN;
  const app = createHandler(async (req) => (req.headers.get('x-test-auth') === 'none' ? null : { email }));
  const call = (method, path, body, headers = {}) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { env, call, setEmail: (e) => { email = e; } };
}
const ctx = { pillars: F.PILLARS, categories: [{ id: 'c1', name: 'Accounting', slug: 'accounting' }], industries: [{ id: 'i1', name: 'Retail', slug: 'retail' }], authors: [{ id: 'editorial-team', name: 'WarihKarya Editorial Team' }], tags: [{ id: 't1', name: 'ERP', slug: 'erp' }], current: { title: '' } };

test('parseFields: fenced block, inline values, aliases, "-" skipped, unknown reported', () => {
  const p = F.parseFields('Sure!\n```markdown\n@@ Title\nA   title\n@@ Slug: my-slug\n@@ Executive summary\nShort.\n@@ Body\n## H\n\ntext\n@@ Tags\n- erp\n- cost\n@@ SEO title\n-\n@@ Mystery\nx\n```');
  assert.equal(p.fields.title, 'A title'); assert.equal(p.fields.slug, 'my-slug'); assert.equal(p.fields.summary, 'Short.'); assert.equal(p.fields.body, '## H\n\ntext');
  assert.equal(p.fields.tags, 'erp, cost'); assert.deepEqual(p.skipped, ['seo_title']); assert.deepEqual(p.unknown, ['Mystery']);
  assert.deepEqual(F.parseFields('no markers here').fields, {});
});

test('normalizeBody turns AI Markdown into the dialect worker/md.ts renders', () => {
  const src = '# My Title\n\nIntro with *italic*, `code`, <b>html</b> and [link](https://x.com/a_b_c "title") plus [mail](mailto:a@b.c).\n\n#### Deep\n1. One\n2. Two\n   - nested\n\n| Cost | Type | Note |\n|---|---|---|\n| License | One-time | per user |\n\n> quoted\n\n---\n![x](https://evil.example/i.png)\n![ok](/media/123e4567-e89b-12d3-a456-426614174000.png)\n```\ncode line\n```\n';
  const r = F.normalizeBody(src, { title: 'My Title' }); const t = r.text;
  for (const bad of ['# My Title', '*italic*', '`', '<b>', '"title"', 'mailto', '1.', '| Cost', '> ', '---', 'evil.example']) assert.ok(!t.includes(bad), `${bad} should be gone:\n${t}`);
  assert.ok(t.includes('[link](https://x.com/a_b_c)')); assert.ok(t.includes('### Deep')); assert.ok(t.includes('- One\n- Two\n- nested')); assert.ok(t.includes('- **License** \u2014 Type: One-time; Note: per user'));
  assert.ok(t.includes('![ok](/media/123e4567-e89b-12d3-a456-426614174000.png)')); assert.ok(t.includes('code line'));
  assert.ok(r.warnings.length >= 8 && r.warnings.every((w) => w.text));
  // the normalised text renders as real structure on the public renderer
  const html = renderMarkdown(t).html; assert.ok(html.includes('<h3') && html.includes('<li>') && !html.includes('| Cost') && html.includes('<img'), html);
  assert.equal(F.normalizeBody(t, { title: 'My Title' }).warnings.length, 0, 'normalising twice changes nothing');
});

test('planArticleImport maps options, fixes the SEO title suffix, clips and warns', () => {
  const p = F.parseFields('@@ Title\nERP TCO\n@@ Pillar\ncost guides\n@@ Category\naccounting\n@@ Industry\nMining\n@@ Author\nWarihKarya Editorial Team\n@@ Tags\nerp, New Topic\n@@ Verified date\n2026-12-08\n@@ SEO title\nERP TCO Guide\n@@ SEO description\n' + 'x'.repeat(200) + '\n@@ Editor notes\n- n');
  const r = F.planArticleImport(p, { ...ctx, today: '2026-12-09' });
  assert.equal(r.patch.slug, 'erp-tco'); assert.equal(r.patch.pillar, 'cost-guides'); assert.equal(r.patch.category_id, 'c1'); assert.equal(r.patch.author_id, 'editorial-team'); assert.equal(r.patch.industry_id, undefined);
  assert.deepEqual(r.tags, { ids: ['t1'], fresh: ['New Topic'] }); assert.equal(r.patch.verified_at, '2026-12-08'); assert.equal(r.patch.seo_title, 'ERP TCO Guide | WarihKarya'); assert.equal(r.patch.seo_description.length, 170);
  assert.ok(r.warnings.some((w) => w.includes('Mining')) && r.warnings.some((w) => w.includes('cut from'))); assert.equal(r.notes, '- n');
  const bad = F.planArticleImport(F.parseFields('@@ Verified date\nnot a date\n@@ SEO title\n' + 'w'.repeat(68)), ctx); assert.equal(bad.patch.verified_at, undefined); assert.ok(bad.warnings.some((w) => w.includes('no room')));
  assert.equal(F.planVendorImport(F.parseFields('@@ Name\nAcme\n@@ Website\nnot-a-url\n@@ Summary\nS')).patch.website_url, undefined);
});

test('editorialChecks: server publish gate + WarihKarya editorial rules', () => {
  const ok = F.editorialChecks({ summary: 's', body_md: '## A\n\n' + 'word '.repeat(320) + '\n\n## Sources\n- [x](https://x.com)', seo_description: 'd'.repeat(130), verified_at: '2026-12-01' }, '2026-12-09');
  assert.ok(ok.filter((c) => c.gate).every((c) => c.level === 'ok')); assert.equal(ok.filter((c) => c.level === 'warn').length, 0, JSON.stringify(ok));
  const bad = F.editorialChecks({ summary: '', body_md: 'The best tool costs $50 [VERIFY: price]', seo_description: '', verified_at: '2026-01-01' }, '2026-12-09');
  assert.equal(bad.filter((c) => c.level === 'bad').length, 3); const t = bad.map((c) => c.text).join('|');
  assert.ok(/VERIFY/.test(t) && /source link/.test(t) && /superlative/.test(t) && /Sources/.test(t) && /days old/.test(t));
});

test('buildPrompt: every kind carries the WarihKarya rules and exactly its @@ fields', () => {
  const base = { pillars: F.PILLARS, categories: ctx.categories, industries: ctx.industries, authors: ctx.authors, tags: ctx.tags, vendors: [{ id: 'v1', name: 'Acme' }], vendorData: { v1: { id: 'v1', name: 'Acme', website_url: 'https://acme.example', summary: 'Acme ERP.', pricing: [{ plan_name: 'Pro', price_amount: 12.5, currency: 'USD', unit: 'per user', billing_period: 'month', source_url: 'https://acme.example/pricing', verified_at: '2026-12-01', notes: '' }] } }, published: [{ id: 'a1', title: 'ROI guide', pillar: 'cost-guides', slug: 'roi' }], media: [], today: '2026-12-09' };
  const art = P.buildPrompt('article', { title: 'ERP TCO', pillar: 'cost-guides', tone: P.TONES[0], len: P.LENGTHS[1], format: 'auto', research: true, vendorIds: ['v1'], pages: ['/templates-tools/tco-calculator/'], links: ['a1'], imgs: [], opinion: 'auto', author: 'WarihKarya Editorial Team' }, base);
  for (const must of ['WarihKarya', 'Cost guide'.toLowerCase(), 'Never invent', 'Do not rank', 'NOT supported: tables, numbered lists, italics', 'INCLUDING the suffix " | WarihKarya"', 'USD 12.5 per user per month; source https://acme.example/pricing; checked 2026-12-01', '/templates-tools/tco-calculator/', '/cost-guides/roi/', '2026-12-09', '[VERIFY:']) assert.ok(art.toLowerCase().includes(must.toLowerCase()), 'missing: ' + must);
  const markers = (s) => [...s.matchAll(/^@@ (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(markers(art), F.FIELD_SETS.article.map((k) => F.LABEL[k]));
  const kinds = { seo: ['seo', { extra: '' }, { article: { title: 'T', pillar: 'cost-guides', slug: 's', body_md: 'Body', summary: '', seo_title: '', seo_description: '' } }], vendor: ['vendor', { vendorName: 'Acme' }, {}], comparison: ['comparison', { vendorIds: ['v1'] }, {}], taxonomy: ['taxonomy', { tax: 'category', tone: P.TONES[0] }, {}] };
  for (const [k, [kind, v, extra]] of Object.entries(kinds)) { const out = P.buildPrompt(kind, { research: true, ...v }, { ...base, ...extra }); assert.deepEqual(markers(out), F.FIELD_SETS[k].map((x) => F.LABEL[x]), k); assert.ok(out.includes('WarihKarya')); }
  assert.ok(P.buildPrompt('article', { title: 'x', pillar: 'industries', tone: P.TONES[0], len: P.LENGTHS[0], research: false }, base).includes('RESEARCH: OFF'));
  // the prompt and the importer agree: a reply that follows the prompt imports without unknown markers
  const reply = F.FIELD_SETS.article.map((k) => `@@ ${F.LABEL[k]}\nx`).join('\n'); assert.deepEqual(F.parseFields(reply).unknown, []);
});

test('admin tool endpoints: me, summary, logs, markdown preview', async () => {
  const t = setup();
  assert.equal((await t.call('GET', '/api/admin/me', null, { 'x-test-auth': 'none' })).status, 401);
  assert.deepEqual(await (await t.call('GET', '/api/admin/me')).json(), { email: ADMIN });
  const body = { pillar: 'cost-guides', slug: 'old-one', title: 'Old', summary: 's', body_md: '## A\n\n' + 'text '.repeat(20), seo_description: 'd', verified_at: '2020-01-01' };
  const a = await (await t.call('POST', '/api/admin/articles', body)).json(); await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'in_review' }); assert.equal((await t.call('POST', `/api/admin/articles/${a.id}/status`, { status: 'published' })).status, 200);
  await t.call('POST', '/api/admin/articles', { ...body, slug: 'draft-one', title: 'Draft' });
  const s = await (await t.call('GET', '/api/admin/summary')).json();
  assert.equal(s.articles.published, 1); assert.equal(s.articles.draft, 1); assert.equal(s.media, 0); assert.equal(s.stale_articles.length, 1); assert.equal(s.stale_articles[0].id, a.id); assert.equal(s.recent.length, 2); assert.equal(s.stale_days, 90);
  const logs = await (await t.call('GET', '/api/admin/logs?limit=3')).json(); assert.equal(logs.items.length, 3); assert.ok(logs.items[0].id > logs.items[1].id); assert.equal((await (await t.call('GET', '/api/admin/logs?limit=999')).json()).items.length >= 3, true);
  const md = await (await t.call('POST', '/api/admin/markdown', { body_md: '## Hi\n\n- a <script>x</script>' })).json(); assert.ok(md.html.includes('<h2') && md.html.includes('&lt;script&gt;') && !md.html.includes('<script>'));
  assert.equal((await t.call('POST', '/api/admin/markdown', { body_md: 5 })).status, 400); assert.equal((await t.call('GET', '/api/admin/markdown')).status, 405); assert.equal((await t.call('POST', '/api/admin/summary', {})).status, 405);
  assert.equal((await t.call('POST', '/api/admin/markdown', { body_md: 'x' }, { Origin: 'https://evil.example' })).status, 403);
  t.setEmail('intruder@example.com'); assert.equal((await t.call('GET', '/api/admin/summary')).status, 403);
});
