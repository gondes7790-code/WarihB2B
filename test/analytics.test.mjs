import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { makeD1 } from './d1shim.mjs';
import { createHandler } from '../worker/index.ts';
import { resetShellCache } from '../worker/public.ts';
import { analyticsCleanup, normPath, resetAnalyticsSchemaMemo, wibDay } from '../worker/analytics.ts';

const ORIGIN = 'https://warihkarya.com', ADMIN = 'admin@warihkarya.com', SALT = 'x'.repeat(40);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const ASSETS = { fetch: async () => new Response('<html><head></head><body><div id="root"><header class="site-header">H</header></div></body></html>', { headers: { 'Content-Type': 'text/html' } }) };

function setup(over = {}, migrations) {
  resetShellCache(); resetAnalyticsSchemaMemo();
  const env = { DB: makeD1(migrations), ASSETS, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN, ANALYTICS_SALT: SALT, ...over };
  const app = createHandler(async (req) => (req.headers.get('x-test-auth') === 'none' ? null : { email: req.headers.get('x-test-email') || ADMIN }));
  const call = (method, path, body, headers = {}) => app.fetch(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, ...headers }, body }), env);
  const hit = (p, { ip = '203.0.113.7', ua = UA, ref = '', extra = {} } = {}) => call('POST', '/api/analytics/collect', JSON.stringify({ p, r: ref }), { 'User-Agent': ua, 'CF-Connecting-IP': ip, 'Content-Type': 'text/plain', ...extra });
  const summary = async (q = '') => (await call('GET', '/api/admin/analytics/summary' + q)).json();
  return { env, call, hit, summary };
}

test('a visit is counted once as visitor, session and pageview, with source and device', async () => {
  const t = setup();
  assert.equal((await t.hit('/cost-guides/erp-tco/', { ref: 'https://www.google.com/search?q=x' })).status, 204);
  const d = await t.summary();
  assert.deepEqual(d.totals, { pageviews: 1, visitors: 1, sessions: 1 });
  assert.equal(d.series.at(-1).day, wibDay());
  assert.deepEqual(d.sources.map((s) => [s.source, s.sessions]), [['Organic Search', 1]]);
  assert.deepEqual(d.devices.map((x) => [x.device, x.visitors]), [['desktop', 1]]);
  assert.equal(d.pages[0].path, '/cost-guides/erp-tco/');
  assert.equal(d.collecting, true);
});

test('same visitor on another page: pageview +1, visitor and session unchanged; a reload within 3 s is ignored', async () => {
  const t = setup();
  await t.hit('/'); await t.hit('/'); await t.hit('/about/');
  assert.deepEqual((await t.summary()).totals, { pageviews: 2, visitors: 1, sessions: 1 });
  await t.hit('/', { ip: '198.51.100.9', ua: MOBILE });
  const d = await t.summary();
  assert.deepEqual(d.totals, { pageviews: 3, visitors: 2, sessions: 2 });
  assert.deepEqual(Object.fromEntries(d.devices.map((x) => [x.device, x.visitors])), { desktop: 1, mobile: 1 });
});

test('referrer classification: own site and none are Direct, social, other sites are Referral', async () => {
  const t = setup();
  await t.hit('/', { ip: '1.1.1.1', ref: ORIGIN + '/about/' });
  await t.hit('/', { ip: '1.1.1.2', ref: 'https://l.facebook.com/x' });
  await t.hit('/', { ip: '1.1.1.3', ref: 'https://news.example.org/post' });
  const m = Object.fromEntries((await t.summary()).sources.map((s) => [s.source, s.sessions]));
  assert.deepEqual(m, { Direct: 1, Social: 1, Referral: 1 });
});

test('ignored: bots, cross-origin, oversized, bad paths, admin/api/preview/search, and no salt', async () => {
  const t = setup();
  for (const ua of ['Googlebot/2.1', 'curl/8.0', '']) assert.equal((await t.hit('/', { ua })).status, 204);
  assert.equal((await t.hit('/', { extra: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await t.call('GET', '/api/analytics/collect')).status, 405);
  assert.equal((await t.hit('/', { extra: { 'Content-Length': '5000' } })).status, 413);
  for (const p of ['/admin/', '/api/x', '/preview/abcdefgh1', '/search/', '/media/a.png', 'javascript:alert(1)', '/a b/', '/<script>']) assert.equal((await t.hit(p)).status, 204);
  assert.equal((await t.call('POST', '/api/analytics/collect', 'not json', { 'User-Agent': UA })).status, 204);
  assert.equal((await t.summary()).totals.pageviews, 0);
  const nosalt = setup({ ANALYTICS_SALT: undefined });
  await nosalt.hit('/');
  const d = await nosalt.summary(); assert.equal(d.totals.pageviews, 0); assert.equal(d.collecting, false);
});

test('privacy: no raw IP or user agent is stored anywhere', async () => {
  const t = setup();
  await t.hit('/vendors/', { ip: '203.0.113.77', ref: 'https://example.org/secret-path?token=abc' });
  const dump = JSON.stringify(['analytics_daily', 'analytics_pages_daily', 'analytics_sources_daily', 'analytics_devices_daily', 'analytics_countries_daily', 'analytics_visitors_daily'].map((n) => t.env.DB.raw.prepare(`SELECT * FROM ${n}`).all()));
  assert.ok(!dump.includes('203.0.113.77') && !dump.includes('Mozilla') && !dump.includes('token=abc') && !dump.includes('secret-path'));
  assert.match(t.env.DB.raw.prepare('SELECT vhash FROM analytics_visitors_daily').get().vhash, /^[0-9a-f]{24}$/);
});

test('summary is admin-only and validates the range', async () => {
  const t = setup();
  assert.equal((await t.call('GET', '/api/admin/analytics/summary', null, { 'x-test-auth': 'none' })).status, 401);
  assert.equal((await t.call('GET', '/api/admin/analytics/summary', null, { 'x-test-email': 'intruder@example.com' })).status, 403);
  assert.equal((await t.call('GET', '/api/admin/analytics/summary?from=2026-12-09&to=2026-12-01')).status, 400);
  assert.equal((await t.call('GET', '/api/admin/analytics/summary?from=bad')).status, 400);
  assert.equal((await t.call('POST', '/api/admin/analytics/summary', '{}', { 'Content-Type': 'application/json' })).status, 405);
  assert.equal((await t.call('GET', '/api/admin/analytics/other')).status, 404);
  const far = await t.summary('?from=2000-01-01&to=2999-01-01'); assert.ok(far.range.days <= 366 && far.range.to <= wibDay());
});

test('section and path filters count pageviews only; titles come from D1; compare returns the previous period', async () => {
  const t = setup();
  t.env.DB.raw.exec("INSERT INTO vendors (id, slug, name, status) VALUES ('v-00000001','acme','Acme Software','published')");
  await t.hit('/vendors/acme/'); await t.hit('/cost-guides/x/', { ip: '9.9.9.9' }); await t.hit('/', { ip: '9.9.9.8' });
  const all = await t.summary('?compare=1');
  assert.equal(all.totals.pageviews, 3); assert.ok(all.previousSeries && all.previousTotals.pageviews === 0);
  assert.equal(all.pages.find((p) => p.path === '/vendors/acme/').title, 'Acme Software');
  const v = await t.summary('?section=vendors'); assert.equal(v.filtered, true); assert.equal(v.totals.pageviews, 1); assert.equal(v.totals.visitors, 0);
  const p = await t.summary('?path=' + encodeURIComponent('/cost-guides/')); assert.equal(p.totals.pageviews, 1);
  assert.equal((await t.call('GET', '/api/admin/analytics/summary?path=' + encodeURIComponent('/%'))).status, 400); // LIKE wildcards cannot be injected
  assert.equal((await t.summary('?path=' + encodeURIComponent('/_'))).totals.pageviews, 0); // '_' is escaped, not a wildcard
});

test('countries stay hidden below 20 visitors', async () => {
  const t = setup();
  t.env.DB.raw.exec(`INSERT INTO analytics_countries_daily VALUES ('${wibDay()}','ID',19)`);
  assert.equal((await t.summary()).countries, null);
  t.env.DB.raw.exec(`INSERT INTO analytics_countries_daily VALUES ('${wibDay()}','SG',1)`);
  assert.deepEqual((await t.summary()).countries.map((c) => c.country), ['ID', 'SG']);
});

test('a database without the analytics tables heals itself instead of returning 500', async () => {
  const t = setup({}, ['migrations/0001_editorial_core.sql', 'migrations/0002_taxonomy_vendors_media.sql', 'migrations/0003_comparisons.sql']);
  const s = await t.call('GET', '/api/admin/analytics/summary'); assert.equal(s.status, 200);
  await t.hit('/'); assert.equal((await t.summary()).totals.pageviews, 1);
  const ov = await (await t.call('GET', '/api/admin/summary')).json(); assert.equal(ov.traffic.current.pageviews, 1);
});

test('retention: dedup hashes older than 2 days and aggregates older than 400 days are deleted', async () => {
  const t = setup(), db = t.env.DB.raw, old = wibDay(Date.now() - 3 * 864e5), vold = wibDay(Date.now() - 401 * 864e5);
  db.exec(`INSERT INTO analytics_visitors_daily VALUES ('${old}','a',1,'/'),('${wibDay()}','b',1,'/')`);
  db.exec(`INSERT INTO analytics_daily VALUES ('${vold}',1,1,1,'x'),('${old}',1,1,1,'x')`);
  await analyticsCleanup(t.env);
  assert.deepEqual(db.prepare('SELECT vhash FROM analytics_visitors_daily').all().map((r) => r.vhash), ['b']);
  assert.deepEqual(db.prepare('SELECT day FROM analytics_daily').all().map((r) => r.day), [old]);
});

test('admin overview carries a 7-day traffic block', async () => {
  const t = setup(); await t.hit('/');
  const ov = await (await t.call('GET', '/api/admin/summary')).json();
  assert.equal(ov.traffic.series.length, 7); assert.equal(ov.traffic.current.visitors, 1); assert.equal(ov.traffic.collecting, true);
});

test('normPath keeps public paths and rejects everything else', () => {
  assert.equal(normPath('/cost-guides/erp'), '/cost-guides/erp/'); assert.equal(normPath('/sitemap.xml'), '/sitemap.xml'); assert.equal(normPath('/?utm=1'), '/');
  for (const p of ['/admin/x', '/api/a', '/preview/x', '/search/', '/media/x', '/a%20b/', 42, '/a'.repeat(200)]) assert.equal(normPath(p), null);
});

test('worker-rendered pages load the beacon; the static shell does too; admin and previews do not', async () => {
  const t = setup(); t.env.DB.raw.exec("INSERT INTO vendors (id, slug, name, summary, status) VALUES ('v-00000001','acme','Acme','s','published')");
  assert.match(await (await t.call('GET', '/vendors/acme/')).text(), /<script src="\/beacon\.js" defer><\/script>/);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<script src="\/beacon\.js" defer><\/script>/);
  assert.doesNotMatch(readFileSync(new URL('../public/admin/index.html', import.meta.url), 'utf8'), /beacon/);
});

function runBeacon(nav, doc = {}) {
  const sent = []; const src = readFileSync(new URL('../public/beacon.js', import.meta.url), 'utf8');
  const win = { doNotTrack: undefined };
  vm.runInNewContext(src, { navigator: { sendBeacon: (u, b) => { sent.push(u); return true; }, ...nav }, window: win, Blob: class {}, location: { pathname: '/a/' },
    document: { visibilityState: 'visible', referrer: '', querySelector: () => doc.robots ? { content: doc.robots } : null } });
  return sent;
}
test('beacon.js: sends once, but respects DNT, GPC and noindex pages', () => {
  assert.deepEqual(runBeacon({}), ['/api/analytics/collect']);
  assert.deepEqual(runBeacon({ doNotTrack: '1' }), []); assert.deepEqual(runBeacon({ globalPrivacyControl: true }), []);
  assert.deepEqual(runBeacon({}, { robots: 'noindex,follow' }), []);
});
