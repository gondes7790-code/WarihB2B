// Local harness for browser tests: the real Worker handler on node:sqlite, a stub admin identity, and ./public as the assets.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { makeD1 } from '../d1shim.mjs';
import { createHandler } from '../../worker/index.ts';

const PORT = Number(process.env.PORT || 4173); const ORIGIN = `http://localhost:${PORT}`; const PUB = new URL('../../public/', import.meta.url).pathname;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const home = '<html><head><link rel="stylesheet" href="/admin/admin.css"></head><body><div id="root"><a class="skip-link" href="#main">Skip</a><header class="site-header">HEADER</header><main id="main"></main><footer class="site-footer">FOOTER</footer></div></body></html>';
const ASSETS = { fetch: async (req) => {
  const p = new URL(typeof req === 'string' ? req : req.url).pathname;
  if (p === '/') return new Response(home, { headers: { 'Content-Type': 'text/html' } });
  const file = normalize(join(PUB, p.endsWith('/') ? p + 'index.html' : p)); if (!file.startsWith(PUB)) return new Response('nf', { status: 404 });
  try { return new Response(await readFile(file), { headers: { 'Content-Type': types[extname(file)] || 'application/octet-stream' } }); } catch { return new Response('nf', { status: 404 }); }
} };
const bytes = new Map();
const MEDIA = { put: async (k, v, o) => { bytes.set(k, { v: new Uint8Array(v), t: o?.httpMetadata?.contentType }); }, get: async (k) => (bytes.has(k) ? { body: new Blob([bytes.get(k).v]).stream(), httpEtag: '"e"' } : null), delete: async (k) => { bytes.delete(k); } };
const env = { DB: makeD1(), ASSETS, MEDIA, SITE_ORIGIN: ORIGIN, ADMIN_EMAIL: 'admin@warihkarya.com', ANALYTICS_SALT: 'e2e-analytics-salt-'.repeat(2) };
let who = 'admin@warihkarya.com';
const app = createHandler(async () => (who ? { email: who } : null));
createServer(async (rq, rs) => {
  if (rq.url.startsWith('/__who')) { who = new URL(rq.url, ORIGIN).searchParams.get('e') || null; rs.writeHead(204).end(); return; } // test-only identity switch
  const chunks = []; for await (const c of rq) chunks.push(c); const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await app.fetch(new Request(ORIGIN + rq.url, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : body }), env);
  const h = Object.fromEntries(r.headers); rs.writeHead(r.status, h); rs.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log('ready ' + ORIGIN));
