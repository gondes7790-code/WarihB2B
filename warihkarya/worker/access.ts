import type { Env, SessionResolver } from './types.ts';

// Cloudflare Access login. Access authenticates the person at the edge and forwards a signed JWT in the
// Cf-Access-Jwt-Assertion header. We never trust the header's mere presence: the signature, issuer, audience,
// and expiry are all verified here, so a request that bypasses Access (e.g. via a workers.dev URL) is rejected.

type Jwk = JsonWebKey & { kid?: string };
type Fetcher = (url: string) => Promise<{ keys: Jwk[] }>;
const TEAM = /^[a-z0-9-]{1,63}\.cloudflareaccess\.com$/;
const SKEW_SECONDS = 60;

const b64uToBytes = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const parseJson = (s: string) => { try { return JSON.parse(new TextDecoder().decode(b64uToBytes(s))); } catch { return null; } };

const defaultFetch: Fetcher = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('jwks'); return r.json(); };
let jwksCache: { team: string; keys: Jwk[]; at: number } | null = null;
export const resetAccessCache = () => { jwksCache = null; };

async function keyFor(team: string, kid: string, load: Fetcher): Promise<Jwk | null> {
  const fresh = jwksCache && jwksCache.team === team && Date.now() - jwksCache.at < 600_000;
  const find = () => jwksCache?.keys.find((k) => k.kid === kid) ?? null;
  if (fresh && find()) return find();
  // Refresh at most once per minute so unknown key IDs cannot be used to hammer the certs endpoint.
  if (!jwksCache || jwksCache.team !== team || Date.now() - jwksCache.at > 60_000) {
    const { keys } = await load(`https://${team}/cdn-cgi/access/certs`);
    jwksCache = { team, keys: Array.isArray(keys) ? keys : [], at: Date.now() };
  }
  return find();
}

export function makeAccessResolver(opts: { fetchJwks?: Fetcher; now?: () => number } = {}): SessionResolver {
  const load = opts.fetchJwks ?? defaultFetch; const now = opts.now ?? (() => Math.floor(Date.now() / 1000));
  return async (req: Request, env: Env) => {
    const team = (env.ACCESS_TEAM_DOMAIN || '').trim().toLowerCase(); const aud = (env.ACCESS_AUD || '').trim();
    if (!TEAM.test(team) || !aud) return null; // misconfiguration fails closed
    const token = req.headers.get('Cf-Access-Jwt-Assertion'); if (!token) return null;
    const parts = token.split('.'); if (parts.length !== 3) return null;
    const header = parseJson(parts[0]); const claims = parseJson(parts[1]);
    if (!header || !claims || header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    try {
      const jwk = await keyFor(team, header.kid, load); if (!jwk) return null;
      const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64uToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
      if (!ok) return null;
    } catch { return null; }
    const t = now();
    const audOk = Array.isArray(claims.aud) ? claims.aud.includes(aud) : claims.aud === aud;
    if (claims.iss !== `https://${team}` || !audOk) return null;
    if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < t) return null;
    if (typeof claims.nbf === 'number' && claims.nbf - SKEW_SECONDS > t) return null;
    if (typeof claims.email !== 'string' || !claims.email.includes('@')) return null; // service tokens carry no email: not an admin
    return { email: claims.email };
  };
}

export const resolveAccessSession = makeAccessResolver();
