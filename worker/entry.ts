import { createHandler } from './index.ts';
import { resolveAccessSession } from './access.ts';
import { analyticsCleanup } from './analytics.ts';
import type { Env } from './types.ts';

// Production entrypoint: Cloudflare Access identity + server-side ADMIN_EMAIL allowlist.
const handler = createHandler(resolveAccessSession);

export default {
  fetch: (req: Request, env: Env) => handler.fetch(req, env),
  // Daily cron (wrangler.jsonc triggers.crons): drop dedup hashes older than 2 days and aggregates older than 400 days.
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(analyticsCleanup(env).catch((e) => console.error('analytics cleanup', e instanceof Error ? e.message : 'error')));
  },
};
