// First-party, privacy-friendly analytics. Flow: public/beacon.js -> POST /api/analytics/collect -> daily aggregates in D1 -> GET /api/admin/analytics/summary.
// Never stores a raw IP, raw user agent or cookie. De-duplication uses a daily hash (secret salt + Jakarta date + IP + UA) that the cron deletes after 2 days.
import type { Env } from './types.ts';
import { json } from './auth.ts';

// ---------- schema recovery ----------
// `wrangler deploy` does NOT run D1 migrations, so a fresh deploy can lack these tables ("no such table"). The statements below are
// identical to migrations/0004_analytics.sql and idempotent; they run at most once per isolate, and only after a query reports a missing table.
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS analytics_daily (day TEXT PRIMARY KEY NOT NULL, pageviews INTEGER NOT NULL DEFAULT 0, visitors INTEGER NOT NULL DEFAULT 0, sessions INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS analytics_pages_daily (day TEXT NOT NULL, path TEXT NOT NULL, pageviews INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, path))',
  "CREATE TABLE IF NOT EXISTS analytics_sources_daily (day TEXT NOT NULL, source TEXT NOT NULL, host TEXT NOT NULL DEFAULT '', sessions INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, source, host))",
  'CREATE TABLE IF NOT EXISTS analytics_devices_daily (day TEXT NOT NULL, device TEXT NOT NULL, visitors INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, device))',
  'CREATE TABLE IF NOT EXISTS analytics_countries_daily (day TEXT NOT NULL, country TEXT NOT NULL, visitors INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, country))',
  "CREATE TABLE IF NOT EXISTS analytics_visitors_daily (day TEXT NOT NULL, vhash TEXT NOT NULL, last_ts INTEGER NOT NULL, last_path TEXT NOT NULL DEFAULT '', PRIMARY KEY (day, vhash))",
];
let schemaReady: Promise<void> | null = null;
export const resetAnalyticsSchemaMemo = () => { schemaReady = null; };
export function ensureAnalyticsSchema(env: Env): Promise<void> {
  if (!schemaReady) schemaReady = env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q))).then(() => undefined, (e) => { schemaReady = null; throw e; });
  return schemaReady;
}
const isMissingTable = (e: unknown) => /no such table|no such column/i.test(String((e as Error)?.message || e));
async function withSchema<T>(env: Env, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (!isMissingTable(e)) throw e;
    await ensureAnalyticsSchema(env);
    return fn();
  }
}

// ---------- helpers ----------
/** Calendar day (YYYY-MM-DD) in Asia/Jakarta (UTC+7, no DST). */
export const wibDay = (t: number | Date = Date.now()) => new Date(+t + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(+new Date(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((+new Date(b + 'T00:00:00Z') - +new Date(a + 'T00:00:00Z')) / 864e5) + 1;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const clientIp = (req: Request) => req.headers.get('CF-Connecting-IP') || 'unknown';
async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Writes must come from this site: Origin when present, otherwise Sec-Fetch-Site must be same-origin. */
function sameOrigin(req: Request, env: Env): boolean {
  const o = req.headers.get('Origin');
  if (o) { const ok = new Set([new URL(req.url).origin]); try { ok.add(new URL(env.SITE_ORIGIN).origin); } catch { /* invalid SITE_ORIGIN */ } return ok.has(o); }
  return req.headers.get('Sec-Fetch-Site') === 'same-origin';
}
/** true = reject. Uses the rate-limit binding when present, else a per-location Cache API counter (not available in tests). */
async function overLimit(env: Env, ip: string): Promise<boolean> {
  if (env.RATE_LIMITER_COLLECT) { try { return !(await env.RATE_LIMITER_COLLECT.limit({ key: `collect:${ip}` })).success; } catch (e) { console.error('ratelimit', e instanceof Error ? e.message : 'error'); } }
  const c = (globalThis as unknown as { caches?: { default: { match(r: Request): Promise<Response | undefined>; put(r: Request, s: Response): Promise<void> } } }).caches?.default;
  if (!c) return false;
  const k = new Request(`https://rl.internal/collect/${encodeURIComponent(ip)}`);
  let n = 0, t = Date.now();
  const hit = await c.match(k);
  if (hit) { const d = (await hit.json()) as { n: number; t: number }; n = d.n; t = d.t; }
  n++;
  await c.put(k, new Response(JSON.stringify({ n, t }), { headers: { 'Cache-Control': `max-age=${Math.max(1, 60 - Math.floor((Date.now() - t) / 1000))}` } }));
  return n > 60;
}

/** Cloudflare request metadata (`request.cf`); absent outside the Workers runtime. */
const cf = (req: Request) => (req as unknown as { cf?: { country?: string; botManagement?: { verifiedBot?: boolean } } }).cf;
const SESSION_GAP = 30 * 60 * 1000;
const BOT = /bot|crawl|spider|slurp|bing|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|java\/|go-http|axios|node-fetch|httpclient|scrapy/i;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|baidu|brave|startpage|qwant)\./i;
const SOCIAL = /(^|\.)(facebook|instagram|twitter|x|t|youtube|youtu|tiktok|whatsapp|wa|telegram|linkedin|pinterest|reddit|threads|lnkd)\.(com|co|be|me|in|net)$/i;
export const hasSalt = (env: Env) => typeof env.ANALYTICS_SALT === 'string' && env.ANALYTICS_SALT.length >= 16;

/** Only public pages are measured: never the API, admin, previews, search or media. Returns a normalised path or null. */
export function normPath(p: unknown): string | null {
  if (typeof p !== 'string' || p.length > 300) return null;
  let path: string; try { path = new URL(p, 'https://x.invalid').pathname; } catch { return null; }
  if (!/^\/[A-Za-z0-9/_\-.~]*$/.test(path) || path.length > 200) return null; // no '%': Warih slugs are ASCII, so encoded junk is never a real page
  if (/^\/(api|admin|preview|search|assets|media)(\/|$)/.test(path)) return null;
  if (!path.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(path)) path += '/';
  return path;
}
const device = (ua: string) => (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop');

export async function collect(req: Request, env: Env): Promise<Response> {
  const no = () => new Response(null, { status: 204 });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!sameOrigin(req, env)) return json({ error: 'forbidden' }, 403);
  const ip = clientIp(req);
  if (await overLimit(env, ip)) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  if (Number(req.headers.get('Content-Length') || 0) > 1024) return json({ error: 'too_large' }, 413);
  if (!hasSalt(env)) return no(); // without a secret salt the dedup hash would be guessable: measure nothing
  const ua = req.headers.get('User-Agent') || '';
  if (!ua || BOT.test(ua) || cf(req)?.botManagement?.verifiedBot) return no();
  let b: { p?: string; r?: string } = {};
  try { b = JSON.parse((await req.text()).slice(0, 1024)); } catch { return no(); }
  const path = normPath(b?.p); if (!path) return no();

  const now = Date.now(), day = wibDay(now); let site = ''; try { site = new URL(env.SITE_ORIGIN).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
  let source = 'Direct', host = '';
  if (typeof b.r === 'string' && b.r) { try {
    const h = new URL(b.r).hostname.replace(/^www\./, '').toLowerCase();
    if (h && h !== site) { host = h.slice(0, 80); source = SEARCH.test(h) ? 'Organic Search' : SOCIAL.test(h) ? 'Social' : 'Referral'; if (source !== 'Referral') host = h.replace(/^(m|l|lm|mobile)\./, ''); }
  } catch { /* ignore bad referrer */ } }

  const vhash = (await sha256Hex(`${env.ANALYTICS_SALT}|${day}|${ip}|${ua}`)).slice(0, 24);
  let prev: { last_ts: number; last_path: string } | null = null;
  try { prev = await withSchema(env, () => env.DB.prepare('SELECT last_ts, last_path FROM analytics_visitors_daily WHERE day = ? AND vhash = ?').bind(day, vhash).first<{ last_ts: number; last_path: string }>()); }
  catch (e) { console.error('collect', e instanceof Error ? e.message : 'error'); return no(); }
  if (prev && prev.last_path === path && now - prev.last_ts < 3000) return no(); // reload or double fire within 3 s
  const nv = prev ? 0 : 1, ns = !prev || now - prev.last_ts > SESSION_GAP ? 1 : 0;
  const ts = new Date(now).toISOString(), db = env.DB;
  const st = [
    db.prepare('INSERT INTO analytics_visitors_daily (day, vhash, last_ts, last_path) VALUES (?,?,?,?) ON CONFLICT(day, vhash) DO UPDATE SET last_ts = excluded.last_ts, last_path = excluded.last_path').bind(day, vhash, now, path),
    db.prepare('INSERT INTO analytics_daily (day, pageviews, visitors, sessions, updated_at) VALUES (?,1,?,?,?) ON CONFLICT(day) DO UPDATE SET pageviews = pageviews + 1, visitors = visitors + excluded.visitors, sessions = sessions + excluded.sessions, updated_at = excluded.updated_at').bind(day, nv, ns, ts),
    db.prepare('INSERT INTO analytics_pages_daily (day, path, pageviews) VALUES (?,?,1) ON CONFLICT(day, path) DO UPDATE SET pageviews = pageviews + 1').bind(day, path),
  ];
  if (ns) st.push(db.prepare('INSERT INTO analytics_sources_daily (day, source, host, sessions) VALUES (?,?,?,1) ON CONFLICT(day, source, host) DO UPDATE SET sessions = sessions + 1').bind(day, source, host));
  if (nv) {
    st.push(db.prepare('INSERT INTO analytics_devices_daily (day, device, visitors) VALUES (?,?,1) ON CONFLICT(day, device) DO UPDATE SET visitors = visitors + 1').bind(day, device(ua)));
    const cc = String(cf(req)?.country || '').toUpperCase();
    if (/^[A-Z]{2}$/.test(cc) && cc !== 'XX') st.push(db.prepare('INSERT INTO analytics_countries_daily (day, country, visitors) VALUES (?,?,1) ON CONFLICT(day, country) DO UPDATE SET visitors = visitors + 1').bind(day, cc));
  }
  try { await withSchema(env, () => db.batch(st)); } catch (e) { console.error('collect', e instanceof Error ? e.message : 'error'); } // measuring must never break a public page
  return no();
}

/** Retention: dedup hashes 2 days, aggregates 400 days (~13 months). Called by the daily cron. */
export async function analyticsCleanup(env: Env) {
  const d2 = wibDay(Date.now() - 2 * 864e5), d400 = wibDay(Date.now() - 400 * 864e5);
  await ensureAnalyticsSchema(env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM analytics_visitors_daily WHERE day < ?').bind(d2),
    ...['analytics_daily', 'analytics_pages_daily', 'analytics_sources_daily', 'analytics_devices_daily', 'analytics_countries_daily'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE day < ?`).bind(d400)),
  ]);
}

// ---------- reporting ----------
type Row = { day: string; pageviews: number; visitors: number; sessions: number };
const MIN_COUNTRY_TOTAL = 20;
export const SECTIONS = ['software-reviews', 'cost-guides', 'templates-tools', 'industries', 'vendors', 'compare'] as const;
const HUB_NAME: Record<string, string> = { 'software-reviews': 'Software Reviews', 'cost-guides': 'Cost Guides', 'templates-tools': 'Templates & Tools', industries: 'Industries', vendors: 'Vendors', compare: 'Comparisons' };

async function totals(env: Env, from: string, to: string) {
  const r = await env.DB.prepare('SELECT day, pageviews, visitors, sessions FROM analytics_daily WHERE day BETWEEN ? AND ? ORDER BY day').bind(from, to).all<Row>();
  const map = new Map(r.results.map((x) => [x.day, x])), series: Row[] = [], t = { pageviews: 0, visitors: 0, sessions: 0 };
  for (let d = from; d <= to; d = addDays(d, 1)) { const x = map.get(d) || { day: d, pageviews: 0, visitors: 0, sessions: 0 }; series.push(x); t.pageviews += x.pageviews; t.visitors += x.visitors; t.sessions += x.sessions; }
  return { series, total: t };
}
async function pageSeries(env: Env, from: string, to: string, like: string) {
  const r = await env.DB.prepare("SELECT day, SUM(pageviews) AS pageviews FROM analytics_pages_daily WHERE day BETWEEN ? AND ? AND path LIKE ? ESCAPE '\\' GROUP BY day").bind(from, to, like).all<{ day: string; pageviews: number }>();
  const m = new Map(r.results.map((x) => [x.day, x.pageviews])), series: Row[] = []; let pv = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) { const p = m.get(d) || 0; pv += p; series.push({ day: d, pageviews: p, visitors: 0, sessions: 0 }); }
  return { series, total: { pageviews: pv, visitors: 0, sessions: 0 } };
}
const prettify = (path: string) => { const last = path.split('/').filter(Boolean).pop() || ''; return last ? last.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) : path; };

/** Titles come from D1 (articles, vendors, comparisons), never from beacon data. */
async function pageTitles(env: Env, paths: string[]) {
  const art: string[] = [], ven: string[] = [], cmp: string[] = [];
  for (const p of paths) { const [a, b] = p.split('/').filter(Boolean); if (!b) continue; if (a === 'vendors') ven.push(b); else if (a === 'compare') cmp.push(b); else if ((SECTIONS as readonly string[]).includes(a)) art.push(b); }
  const titles = new Map<string, string>(), qs = (n: number) => Array(n).fill('?').join(',');
  if (art.length) for (const x of (await env.DB.prepare(`SELECT pillar, slug, title FROM articles WHERE deleted_at IS NULL AND slug IN (${qs(art.length)})`).bind(...art).all<{ pillar: string; slug: string; title: string }>()).results) titles.set(`/${x.pillar}/${x.slug}/`, x.title);
  if (ven.length) for (const x of (await env.DB.prepare(`SELECT slug, name FROM vendors WHERE deleted_at IS NULL AND slug IN (${qs(ven.length)})`).bind(...ven).all<{ slug: string; name: string }>()).results) titles.set(`/vendors/${x.slug}/`, x.name);
  if (cmp.length) for (const x of (await env.DB.prepare(`SELECT slug, title FROM comparisons WHERE deleted_at IS NULL AND slug IN (${qs(cmp.length)})`).bind(...cmp).all<{ slug: string; title: string }>()).results) titles.set(`/compare/${x.slug}/`, x.title);
  return titles;
}

async function summaryRaw(env: Env, url: URL): Promise<Response> {
  const today = wibDay();
  let to = url.searchParams.get('to') || today, from = url.searchParams.get('from') || addDays(to, -6);
  if (!DAY_RE.test(from) || !DAY_RE.test(to) || from > to) return json({ error: 'invalid', detail: 'from/to must be YYYY-MM-DD with from <= to' }, 400);
  if (to > today) to = today;
  if (from > to) from = to;
  if (daysBetween(from, to) > 366) from = addDays(to, -365);
  const len = daysBetween(from, to), compare = url.searchParams.get('compare') === '1', pFrom = addDays(from, -len), pTo = addDays(from, -1);
  const section = (url.searchParams.get('section') || '').replace(/[^a-z0-9-]/g, ''), pathQ = url.searchParams.get('path') || '';
  if (pathQ && !/^\/[A-Za-z0-9/_\-.~]{0,200}$/.test(pathQ)) return json({ error: 'invalid', detail: 'path filter must start with / and use letters, digits, / _ - . ~ only' }, 400);
  const pathFilter = pathQ;
  const like = section ? `/${section}/%` : pathFilter ? `${pathFilter.replace(/[\\%_]/g, (m) => '\\' + m)}%` : '', filtered = !!like;

  const [cur, prv, pagesRes, srcRes, devRes, ctyRes, upd] = await Promise.all([
    filtered ? pageSeries(env, from, to, like) : totals(env, from, to),
    compare ? (filtered ? pageSeries(env, pFrom, pTo, like) : totals(env, pFrom, pTo)) : Promise.resolve(null),
    env.DB.prepare(`SELECT path, SUM(pageviews) AS pageviews FROM analytics_pages_daily WHERE day BETWEEN ?1 AND ?2 ${like ? "AND path LIKE ?3 ESCAPE '\\'" : ''} GROUP BY path ORDER BY pageviews DESC LIMIT 15`).bind(...(like ? [from, to, like] : [from, to])).all<{ path: string; pageviews: number }>(),
    env.DB.prepare('SELECT source, host, SUM(sessions) AS sessions FROM analytics_sources_daily WHERE day BETWEEN ? AND ? GROUP BY source, host ORDER BY sessions DESC').bind(from, to).all<{ source: string; host: string; sessions: number }>(),
    env.DB.prepare('SELECT device, SUM(visitors) AS visitors FROM analytics_devices_daily WHERE day BETWEEN ? AND ? GROUP BY device ORDER BY visitors DESC').bind(from, to).all<{ device: string; visitors: number }>(),
    env.DB.prepare('SELECT country, SUM(visitors) AS visitors FROM analytics_countries_daily WHERE day BETWEEN ? AND ? GROUP BY country ORDER BY visitors DESC LIMIT 10').bind(from, to).all<{ country: string; visitors: number }>(),
    env.DB.prepare('SELECT MAX(updated_at) AS u FROM analytics_daily').first<{ u: string | null }>(),
  ]);
  const titles = await pageTitles(env, pagesRes.results.map((p) => p.path));
  const titleOf = (path: string) => { if (path === '/') return 'Home'; const seg = path.split('/').filter(Boolean); return titles.get(path) || (seg.length === 1 && HUB_NAME[seg[0]]) || prettify(path); };
  const pages = pagesRes.results.map((p) => ({ path: p.path, title: titleOf(p.path), pageviews: p.pageviews }));
  const sessTotal = srcRes.results.reduce((a, x) => a + x.sessions, 0), bySource = new Map<string, number>();
  for (const s of srcRes.results) bySource.set(s.source, (bySource.get(s.source) || 0) + s.sessions);
  const devTotal = devRes.results.reduce((a, x) => a + x.visitors, 0), ctyTotal = ctyRes.results.reduce((a, x) => a + x.visitors, 0), pct = (n: number, t: number) => (t ? Math.round((n / t) * 1000) / 10 : 0);
  return json({
    range: { from, to, days: len }, previous: compare ? { from: pFrom, to: pTo } : null, filtered, timezone: 'Asia/Jakarta', collecting: hasSalt(env),
    totals: cur.total, previousTotals: prv?.total ?? null, series: cur.series, previousSeries: prv?.series ?? null,
    sources: [...bySource].map(([source, sessions]) => ({ source, sessions, pct: pct(sessions, sessTotal) })).sort((a, b) => b.sessions - a.sessions),
    referrers: srcRes.results.filter((s) => s.host).slice(0, 10), pages,
    devices: devRes.results.map((d) => ({ ...d, pct: pct(d.visitors, devTotal) })),
    countries: ctyTotal >= MIN_COUNTRY_TOTAL ? ctyRes.results : null, countriesMin: MIN_COUNTRY_TOTAL, updated_at: upd?.u ?? null,
    definitions: {
      visitors: 'Estimated unique visitors per day (daily hash of IP + user agent, no cookie), summed over the range. A person who returns on another day is counted again.',
      sessions: 'A run of visits from the same visitor; a new session starts after 30 minutes of inactivity.',
      pageviews: 'Public pages that loaded and sent the beacon. Bots, Do Not Track / Global Privacy Control visitors, admin, previews and reloads within 3 seconds are ignored.',
    },
  });
}

/** GET /api/admin/analytics/summary?from=&to=&compare=1&section=&path= (the caller has already passed requireAdmin). */
export async function analyticsAdmin(req: Request, env: Env, parts: string[]): Promise<Response> {
  if (parts[1] !== 'summary' || parts.length > 2) return json({ error: 'not_found' }, 404);
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  return withSchema(env, () => summaryRaw(env, new URL(req.url)));
}

/** Last 7 days vs the 7 before, for the admin Overview. Never throws: the Overview must still load if analytics is unreadable. */
export async function trafficSnapshot(env: Env) {
  const today = wibDay(), from = addDays(today, -6), pFrom = addDays(today, -13), pTo = addDays(today, -7), zero = { pageviews: 0, visitors: 0, sessions: 0 };
  try {
    const [cur, prv] = await withSchema(env, () => Promise.all([totals(env, from, today), totals(env, pFrom, pTo)]));
    return { current: cur.total, previous: prv.total, series: cur.series, from, to: today, collecting: hasSalt(env) };
  } catch (e) {
    console.error('traffic snapshot', e instanceof Error ? e.message : 'error');
    return { current: zero, previous: zero, series: [] as Row[], from, to: today, collecting: hasSalt(env), error: 'Visitor statistics could not be read. Run `pnpm db:migrate:remote` and reload.' };
  }
}
