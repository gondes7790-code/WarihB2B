import type { Env, SessionResolver } from './types.ts';
import { adminRoute } from './admin.ts';
import { publicRoute, sitemap } from './public.ts';
import { secure } from './security.ts';
import { json } from './auth.ts';
import { searchRoute } from './search.ts';
import { vendorPublic } from './vendors.ts';
import { comparisonPublic } from './comparisons.ts';
import { directoryRoute } from './directory.ts';
import { mediaPublic } from './media.ts';
import { collect } from './analytics.ts';

/** `resolve` returns the Cloudflare Access identity (see worker/access.ts); tests inject a stub. */
export function createHandler(resolve: SessionResolver) {
  return {
    async fetch(req: Request, env: Env): Promise<Response> {
      const url = new URL(req.url); const path = url.pathname;
      const done = (r: Response) => secure(r, path, env.CSP_REPORT_ONLY === '1');
      try {
        const admin = await adminRoute(req, env, path, resolve); if (admin) return done(admin);
        if (path === '/api/analytics/collect') return done(await collect(req, env));
        const readOnly = req.method === 'GET' || req.method === 'HEAD';
        if (readOnly && path === '/api/search') return done(await searchRoute(req, env, url));
        if (readOnly) { const v = await vendorPublic(env, path); if (v) return done(v); const c = await comparisonPublic(env, path); if (c) return done(c); }
        if (path.startsWith('/api/')) return done(json({ error: 'not_found' }, 404));
        if (readOnly) { const m = await mediaPublic(env, path); if (m) return done(m); }
        if (path === '/sitemap.xml' && req.method === 'GET') return done(await sitemap(env));
        if (path === '/robots.txt') return done(new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /preview/\nDisallow: /admin/\nDisallow: /search/\nSitemap: ${env.SITE_ORIGIN}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
        if (req.method === 'GET' || req.method === 'HEAD') { const r = (await directoryRoute(env, path)) ?? (await publicRoute(req, env, path)); if (r) return done(r); }
        if (env.ASSETS) return done(await env.ASSETS.fetch(req));
        return done(new Response('Not found', { status: 404 }));
      } catch (err) {
        console.error('unhandled', err instanceof Error ? err.message : 'error');
        return done(json({ error: 'server_error' }, 500));
      }
    },
  };
}
