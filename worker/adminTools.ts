import type { Env } from './types.ts';
import { json } from './auth.ts';
import { readJson } from './util.ts';
import { renderMarkdown } from './md.ts';
import { trafficSnapshot } from './analytics.ts';

/** Facts and prices older than this many days are flagged on the admin overview ("verified" dates must stay honest). */
export const STALE_DAYS = 90;
const cutoff = () => new Date(Date.now() - STALE_DAYS * 86_400_000).toISOString().slice(0, 10);

async function byStatus(env: Env, table: 'articles' | 'vendors' | 'comparisons') {
  const rows = (await env.DB.prepare(`SELECT status, COUNT(*) AS c FROM ${table} WHERE deleted_at IS NULL GROUP BY status`).all<{ status: string; c: number }>()).results;
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.c)]));
}

async function summary(env: Env) {
  const db = env.DB; const old = cutoff();
  const media = await db.prepare('SELECT COUNT(*) AS c FROM media WHERE deleted_at IS NULL').first<{ c: number }>();
  const staleArticles = (await db.prepare("SELECT id, pillar, title, verified_at FROM articles WHERE deleted_at IS NULL AND status = 'published' AND (verified_at IS NULL OR verified_at < ?) ORDER BY verified_at LIMIT 8").bind(old).all()).results;
  const stalePrices = (await db.prepare("SELECT p.id, p.vendor_id, v.name AS vendor_name, p.plan_name, p.verified_at FROM vendor_pricing p JOIN vendors v ON v.id = p.vendor_id WHERE v.deleted_at IS NULL AND v.status = 'published' AND p.verified_at < ? ORDER BY p.verified_at LIMIT 8").bind(old).all()).results;
  const inReview = (await db.prepare("SELECT id, pillar, title, updated_at FROM articles WHERE deleted_at IS NULL AND status = 'in_review' ORDER BY updated_at DESC LIMIT 5").all()).results;
  const recent = (await db.prepare('SELECT id, pillar, title, status, updated_at FROM articles WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 6').all()).results;
  return { articles: await byStatus(env, 'articles'), vendors: await byStatus(env, 'vendors'), comparisons: await byStatus(env, 'comparisons'), media: Number(media?.c ?? 0), stale_days: STALE_DAYS, stale_articles: staleArticles, stale_prices: stalePrices, in_review: inReview, recent, traffic: await trafficSnapshot(env) };
}

/** Small read-only helpers for the admin screens: identity, overview numbers, activity log, and the Markdown preview. */
export async function toolsAdmin(req: Request, env: Env, parts: string[], actor: string): Promise<Response> {
  const res = parts[0];
  if (parts.length > 1) return json({ error: 'not_found' }, 404);
  if (res === 'markdown') {
    // Preview uses the very same renderer as the public article page, so what the editor sees is what readers get.
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const b = await readJson(req); if (!b || typeof b.body_md !== 'string' || b.body_md.length > 100_000) return json({ error: 'bad_request', detail: 'body_md (text, max 100000) required' }, 400);
    return json(renderMarkdown(b.body_md));
  }
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (res === 'me') return json({ email: actor });
  if (res === 'summary') return json(await summary(env));
  if (res === 'logs') {
    const n = Number(new URL(req.url).searchParams.get('limit') || 100); const limit = Number.isInteger(n) && n >= 1 && n <= 200 ? n : 100;
    return json({ items: (await env.DB.prepare('SELECT id, actor, action, target, created_at FROM activity_logs ORDER BY id DESC LIMIT ?').bind(limit).all()).results });
  }
  return json({ error: 'not_found' }, 404);
}
