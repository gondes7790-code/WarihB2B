import type { Env, SessionResolver, Status } from './types.ts';
import { STATUSES } from './types.ts';
import { json, requireAdmin } from './auth.ts';
import { create, getById, listAdmin, revisions, setStatus, softDelete, update, validate, withTags } from './articles.ts';
import { renderArticle } from './public.ts';
import { KINDS, taxonomyRoute } from './taxonomy.ts';
import type { Kind } from './taxonomy.ts';
import { vendorAdmin } from './vendors.ts';
import { comparisonAdmin } from './comparisons.ts';
import { mediaAdmin } from './media.ts';
import { toolsAdmin } from './adminTools.ts';
import { analyticsAdmin } from './analytics.ts';
import { ID, readJson } from './util.ts';

async function articleAdmin(req: Request, env: Env, parts: string[], actor: string): Promise<Response> {
  const id = parts[1];
  if (!id) {
    if (req.method === 'GET') { const s = new URL(req.url).searchParams.get('status') || undefined; if (s && !STATUSES.includes(s as Status)) return json({ error: 'bad_request' }, 400); return json({ items: await listAdmin(env.DB, s) }); }
    if (req.method === 'POST') {
      const b = await readJson(req); if (!b) return json({ error: 'bad_request', detail: 'JSON body required' }, 400);
      const v = validate(b, false); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const r = await create(env.DB, v.value, actor); if (r === 'duplicate') return json({ error: 'duplicate_slug' }, 409);
      if ('invalid' in r) return json({ error: 'invalid', details: r.invalid }, 422);
      return json(await withTags(env.DB, r), 201);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (!ID.test(id)) return json({ error: 'not_found' }, 404);
  const sub = parts[2];
  if (!sub) {
    if (req.method === 'GET') { const a = await getById(env.DB, id); return a ? json(await withTags(env.DB, a)) : json({ error: 'not_found' }, 404); }
    if (req.method === 'PUT') {
      const b = await readJson(req); if (!b) return json({ error: 'bad_request', detail: 'JSON body required' }, 400);
      const v = validate(b, true); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const r = await update(env.DB, id, v.value, actor); if (r === 'duplicate') return json({ error: 'duplicate_slug' }, 409);
      if (r && 'invalid' in r) return json({ error: 'invalid', details: r.invalid }, 422);
      return r ? json(await withTags(env.DB, r)) : json({ error: 'not_found' }, 404);
    }
    if (req.method === 'DELETE') return (await softDelete(env.DB, id, actor)) ? json({ ok: true }) : json({ error: 'not_found' }, 404);
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (sub === 'status' && req.method === 'POST') {
    const b = await readJson(req); const to = b?.status;
    if (typeof to !== 'string' || !STATUSES.includes(to as Status)) return json({ error: 'invalid', details: ['status is invalid'] }, 422);
    const r = await setStatus(env.DB, id, to as Status, actor);
    if (!r) return json({ error: 'not_found' }, 404);
    return 'error' in r ? json(r, 409) : json(await withTags(env.DB, r.article));
  }
  if (sub === 'revisions' && req.method === 'GET') return json({ items: await revisions(env.DB, id) });
  return json({ error: 'not_found' }, 404);
}

export async function adminRoute(req: Request, env: Env, pathname: string, resolve: SessionResolver): Promise<Response | null> {
  const isApi = pathname.startsWith('/api/admin/'); const prev = pathname.match(/^\/preview\/([\w-]{8,64})$/);
  const ui = pathname === '/admin' || pathname.startsWith('/admin/');
  if (!isApi && !prev && !ui) return null;
  const who = await requireAdmin(req, env, resolve); if (who instanceof Response) return who;
  const actor = who.email;

  if (ui) { // admin screens: static files, only for the verified admin (Access already gates this path at the edge)
    if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405);
    if (pathname === '/admin') return Response.redirect(`${new URL(env.SITE_ORIGIN).origin}/admin/`, 301);
    return env.ASSETS ? env.ASSETS.fetch(req) : json({ error: 'not_found' }, 404);
  }

  if (prev) {
    const a = await getById(env.DB, prev[1]); if (!a) return json({ error: 'not_found' }, 404);
    return renderArticle(env, a, true);
  }
  const parts = pathname.replace('/api/admin/', '').split('/').filter(Boolean);
  const res = parts[0];
  if (res === 'articles') return articleAdmin(req, env, parts, actor);
  if ((KINDS as readonly string[]).includes(res)) return taxonomyRoute(req, env, res as Kind, parts, actor);
  if (res === 'vendors') return vendorAdmin(req, env, parts, actor);
  if (res === 'comparisons') return comparisonAdmin(req, env, parts, actor);
  if (res === 'analytics') return analyticsAdmin(req, env, parts);
  if (res === 'media') return mediaAdmin(req, env, parts, actor);
  if (res === 'me' || res === 'summary' || res === 'logs' || res === 'markdown') return toolsAdmin(req, env, parts, actor);
  return json({ error: 'not_found' }, 404);
}
