import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { makeAccessResolver, resetAccessCache } from '../worker/access.ts';
import { createHandler } from '../worker/index.ts';

const TEAM = 'acme.cloudflareaccess.com'; const AUD = 'aud-tag-123'; const ADMIN = 'admin@warihkarya.com'; const ORIGIN = 'https://warihkarya.com';
const NOW = 1_800_000_000;
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const enc = (o) => b64u(JSON.stringify(o));
async function keypair(kid) {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  return { priv: kp.privateKey, jwk: { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid, alg: 'RS256', use: 'sig' } };
}
async function sign(priv, claims, header = { alg: 'RS256', kid: 'k1', typ: 'JWT' }) {
  const data = `${enc(header)}.${enc(claims)}`;
  return `${data}.${b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', priv, new TextEncoder().encode(data)))}`;
}
const good = (over = {}) => ({ iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, exp: NOW + 600, nbf: NOW - 5, iat: NOW - 5, ...over });
const env = { DB: null, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: ADMIN, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
const reqWith = (jwt) => new Request(ORIGIN + '/api/admin/articles', { headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {} });

async function setup() {
  resetAccessCache();
  const k = await keypair('k1'); let fetches = 0;
  const resolve = makeAccessResolver({ now: () => NOW, fetchJwks: async (url) => { fetches += 1; assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`); return { keys: [k.jwk] }; } });
  return { k, resolve, fetches: () => fetches };
}

test('valid Access JWT yields the email; JWKS is cached', async () => {
  const { k, resolve, fetches } = await setup();
  const jwt = await sign(k.priv, good());
  assert.deepEqual(await resolve(reqWith(jwt), env), { email: ADMIN });
  assert.deepEqual(await resolve(reqWith(jwt), env), { email: ADMIN });
  assert.equal(fetches(), 1);
  assert.deepEqual(await resolve(reqWith(await sign(k.priv, good({ aud: AUD }))), env), { email: ADMIN }); // aud as string
});

test('rejects: missing header, wrong audience, wrong issuer, expired, not yet valid, no email', async () => {
  const { k, resolve } = await setup();
  assert.equal(await resolve(reqWith(null), env), null);
  for (const over of [{ aud: ['other'] }, { iss: 'https://evil.cloudflareaccess.com' }, { exp: NOW - 120 }, { nbf: NOW + 600 }, { email: undefined }, { email: 'not-an-email' }, { exp: 'soon' }])
    assert.equal(await resolve(reqWith(await sign(k.priv, good(over))), env), null, JSON.stringify(over));
});

test('rejects: tampered payload, signature from another key, alg none/HS256, unknown kid, garbage', async () => {
  const { k, resolve } = await setup();
  const jwt = await sign(k.priv, good()); const [h, , s] = jwt.split('.');
  assert.equal(await resolve(reqWith(`${h}.${enc(good({ email: 'intruder@example.com' }))}.${s}`), env), null);
  const other = await keypair('k1');
  assert.equal(await resolve(reqWith(await sign(other.priv, good())), env), null);
  assert.equal(await resolve(reqWith(`${enc({ alg: 'none', kid: 'k1' })}.${enc(good())}.`), env), null);
  assert.equal(await resolve(reqWith(`${enc({ alg: 'HS256', kid: 'k1' })}.${enc(good())}.${s}`), env), null);
  assert.equal(await resolve(reqWith(await sign(k.priv, good(), { alg: 'RS256', kid: 'unknown' })), env), null);
  for (const junk of ['abc', 'a.b', 'a.b.c', '...']) assert.equal(await resolve(reqWith(junk), env), null);
});

test('misconfiguration fails closed (bad team domain, empty AUD, JWKS endpoint down)', async () => {
  const { k, resolve } = await setup(); const jwt = await sign(k.priv, good());
  for (const bad of [{ ACCESS_TEAM_DOMAIN: 'evil.example.com' }, { ACCESS_TEAM_DOMAIN: '' }, { ACCESS_AUD: '' }, { ACCESS_TEAM_DOMAIN: 'x/../acme.cloudflareaccess.com' }])
    assert.equal(await resolve(reqWith(jwt), { ...env, ...bad }), null);
  resetAccessCache();
  const down = makeAccessResolver({ now: () => NOW, fetchJwks: async () => { throw new Error('down'); } });
  assert.equal(await down(reqWith(jwt), env), null);
});

test('end to end: Access identity + allowlist + Origin check protect the admin API', async () => {
  const { k, resolve } = await setup();
  const app = createHandler(resolve); const e = { ...env, DB: makeD1() };
  const call = (method, jwt, body, origin = ORIGIN) => app.fetch(new Request(ORIGIN + '/api/admin/articles', { method, headers: { Origin: origin, 'Content-Type': 'application/json', ...(jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
  const admin = await sign(k.priv, good()); const other = await sign(k.priv, good({ email: 'someone@example.com' }));
  assert.equal((await call('GET', null)).status, 401);
  assert.equal((await call('GET', other)).status, 403);
  assert.equal((await call('GET', admin)).status, 200);
  const art = { pillar: 'industries', slug: 'retail-ops', title: 'Retail ops', summary: 's', body_md: 'x'.repeat(60), seo_description: 'd', verified_at: '2026-12-07' };
  assert.equal((await call('POST', admin, art)).status, 201);
  assert.equal((await call('POST', admin, { ...art, slug: 'other' }, 'https://evil.example')).status, 403);
});
