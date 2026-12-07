import type { Env } from './types.ts';
import { json } from './auth.ts';

// Plain LIKE search over published content. Fine for a few hundred articles; the upgrade path is FTS5 (note: D1 cannot export databases that contain virtual tables).
const like = (q: string) => '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%';

export async function searchRoute(req: Request, env: Env, url: URL): Promise<Response> {
  if (env.RATE_LIMITER_PUBLIC && !(await env.RATE_LIMITER_PUBLIC.limit({ key: req.headers.get('CF-Connecting-IP') || 'unknown' })).success) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
  if (q.length < 2 || q.length > 80) return json({ error: 'bad_request', detail: 'q must be 2 to 80 characters' }, 400);
  const p = like(q);
  const articles = (await env.DB.prepare(
    `SELECT pillar, slug, title, summary, verified_at, published_at FROM articles
     WHERE status = 'published' AND deleted_at IS NULL AND (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR body_md LIKE ? ESCAPE '\\')
     ORDER BY CASE WHEN title LIKE ? ESCAPE '\\' THEN 0 WHEN summary LIKE ? ESCAPE '\\' THEN 1 ELSE 2 END, published_at DESC LIMIT 20`).bind(p, p, p, p, p).all<{ pillar: string; slug: string }>()).results
    .map((a) => ({ ...a, url: `/${a.pillar}/${a.slug}/` }));
  const vendors = (await env.DB.prepare(
    `SELECT slug, name, summary FROM vendors WHERE status = 'published' AND deleted_at IS NULL AND (name LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\') ORDER BY name LIMIT 10`).bind(p, p).all()).results;
  return json({ query: q, articles, vendors });
}
