// Pre-deploy guard. Usage: node scripts/check-release.mjs [staging|production]
// Fails (exit 1) on placeholders, open side doors, a missing Access setup, or a Better Auth / Supabase leftover.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TEAM = /^[a-z0-9-]{1,63}\.cloudflareaccess\.com$/;

export function stripJsonc(text) {
  // Only whole-line and block comments are used in wrangler.jsonc, so URLs ("https://") are never touched.
  return text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
}

export function checkRelease({ wrangler, pkg, workerSources = {}, target = 'production' }) {
  const errs = [];
  const cfg = target === 'staging' ? { ...wrangler, ...(wrangler.env?.staging ?? {}) } : wrangler;
  if (target === 'staging' && !wrangler.env?.staging) errs.push('wrangler.jsonc has no env.staging block');
  if (target === 'staging' && cfg.name === wrangler.name) errs.push('staging Worker must have its own name');
  if (cfg.workers_dev !== false) errs.push('workers_dev must be false (admin must only be reachable through Access)');
  if (cfg.preview_urls !== false) errs.push('preview_urls must be false');
  if (!cfg.routes?.length) errs.push('no route/custom domain: the Worker would be unreachable behind Access');

  const vars = cfg.vars ?? {};
  const team = String(vars.ACCESS_TEAM_DOMAIN ?? '').toLowerCase();
  if (!TEAM.test(team)) errs.push('ACCESS_TEAM_DOMAIN must be <team>.cloudflareaccess.com');
  if (!vars.ACCESS_AUD || /REPLACE/i.test(String(vars.ACCESS_AUD))) errs.push('ACCESS_AUD is a placeholder');
  if (!/^https:\/\/[a-z0-9.-]+$/.test(String(vars.SITE_ORIGIN ?? ''))) errs.push('SITE_ORIGIN must be an https origin without a path');
  if (cfg.routes?.length && vars.SITE_ORIGIN && !cfg.routes.some((r) => (r.pattern ?? r) === new URL(vars.SITE_ORIGIN).hostname)) errs.push('SITE_ORIGIN host does not match a route');

  const db = (cfg.d1_databases ?? []).find((d) => d.binding === 'DB');
  if (!db) errs.push('missing D1 binding DB');
  else if (/REPLACE/i.test(db.database_id)) errs.push('D1 database_id is a placeholder');
  if (target === 'production' && (wrangler.env?.staging?.d1_databases ?? []).some((d) => d.database_id === db?.database_id)) errs.push('production and staging share a D1 database');
  const r2 = (cfg.r2_buckets ?? []).find((b) => b.binding === 'MEDIA');
  if (!r2) errs.push('missing R2 binding MEDIA');
  if (target === 'production' && r2 && r2.bucket_name === wrangler.env?.staging?.r2_buckets?.[0]?.bucket_name) errs.push('production and staging share an R2 bucket');

  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  if (Object.keys(deps).some((d) => /better-auth/i.test(d))) errs.push('better-auth is installed; ADR-001 chose Cloudflare Access');
  for (const [file, src] of Object.entries(workerSources)) if (/(?:from|import\()\s*['"][^'"]*(?:supabase|rutusdev)|\bSUPABASE_[A-Z_]+/i.test(src)) errs.push(`${file} references Supabase/RUtusDev (boundary violation)`);
  return errs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url); const target = process.argv.slice(2).includes('staging') ? 'staging' : 'production';
  const read = (p) => readFileSync(new URL(p, root), 'utf8');
  const workerSources = Object.fromEntries(readdirSync(new URL('worker/', root)).map((f) => [`worker/${f}`, read(`worker/${f}`)]));
  const errs = checkRelease({ wrangler: JSON.parse(stripJsonc(read('wrangler.jsonc'))), pkg: JSON.parse(read('package.json')), workerSources, target });
  if (errs.length) { console.error(`check:release (${target}) FAILED:\n- ${errs.join('\n- ')}`); process.exit(1); }
  console.log(`check:release (${target}) OK`);
}
