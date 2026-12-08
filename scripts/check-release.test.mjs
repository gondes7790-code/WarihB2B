import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkRelease, stripJsonc } from './check-release.mjs';

const good = () => ({
  name: 'warihkarya', workers_dev: false, preview_urls: false, routes: [{ pattern: 'warihkarya.com', custom_domain: true }],
  vars: { SITE_ORIGIN: 'https://warihkarya.com', ACCESS_TEAM_DOMAIN: 'acme.cloudflareaccess.com', ACCESS_AUD: 'abc123' },
  d1_databases: [{ binding: 'DB', database_name: 'warihkarya', database_id: 'prod-id' }], r2_buckets: [{ binding: 'MEDIA', bucket_name: 'm' }],
  env: { staging: { name: 'warihkarya-staging', routes: [{ pattern: 'staging.warihkarya.com' }], workers_dev: false, preview_urls: false,
    vars: { SITE_ORIGIN: 'https://staging.warihkarya.com', ACCESS_TEAM_DOMAIN: 'acme.cloudflareaccess.com', ACCESS_AUD: 'stg' },
    d1_databases: [{ binding: 'DB', database_name: 'warihkarya-staging', database_id: 'stg-id' }], r2_buckets: [{ binding: 'MEDIA', bucket_name: 'm-stg' }] } },
});
const run = (w, extra = {}) => checkRelease({ wrangler: w, pkg: { dependencies: {} }, ...extra });

test('a complete configuration passes for production and staging', () => {
  assert.deepEqual(run(good()), []);
  assert.deepEqual(run(good(), { target: 'staging' }), []);
});
test('the shipped wrangler.jsonc still has placeholders, so it must fail until filled in', () => {
  const w = JSON.parse(stripJsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')));
  assert.match(run(w).join(), /ACCESS_TEAM_DOMAIN/); assert.match(run(w).join(), /ACCESS_AUD/);
  assert.ok(run(w, { target: 'staging' }).length >= 3);
  assert.doesNotMatch(run(w).join(), /workers_dev|route/); // production keeps a route and no workers.dev side door
  assert.ok(w.env.staging.name !== w.name);
});
test('open side doors, shared resources, Better Auth, and Supabase are rejected', () => {
  const w = good(); w.workers_dev = true; assert.match(run(w).join(), /workers_dev/);
  const s = good(); s.env.staging.d1_databases[0].database_id = 'prod-id'; assert.match(run(s).join(), /share a D1/);
  const r = good(); r.env.staging.r2_buckets[0].bucket_name = 'm'; assert.match(run(r).join(), /share an R2/);
  assert.match(checkRelease({ wrangler: good(), pkg: { dependencies: { 'better-auth': '1' } } }).join(), /better-auth/);
  assert.match(run(good(), { workerSources: { 'worker/x.ts': "import { createClient } from '@supabase/supabase-js'" } }).join(), /boundary/);
  const t = good(); t.vars.ACCESS_TEAM_DOMAIN = 'evil.example.com'; assert.match(run(t).join(), /ACCESS_TEAM_DOMAIN/);
});
