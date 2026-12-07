import type { Env, Session, SessionResolver } from './types.ts';

export const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra } });

/**
 * Server-side admin gate. Hiding UI buttons is not security: every admin route calls this.
 * 401 = no valid session; 403 = valid session but not the single allowed admin, or cross-origin write.
 */
export async function requireAdmin(req: Request, env: Env, resolve: SessionResolver): Promise<Session | Response> {
  if (env.RATE_LIMITER_ADMIN) {
    const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await env.RATE_LIMITER_ADMIN.limit({ key: ip })).success) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  }
  const session = await resolve(req, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  if (!env.ADMIN_EMAIL || session.email.trim().toLowerCase() !== env.ADMIN_EMAIL.trim().toLowerCase()) return json({ error: 'forbidden' }, 403);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    // CSRF: browsers always send Origin on cross-site writes; it must be our own origin.
    const origin = req.headers.get('Origin');
    if (origin !== new URL(env.SITE_ORIGIN).origin) return json({ error: 'forbidden', detail: 'bad origin' }, 403);
  }
  return session;
}
