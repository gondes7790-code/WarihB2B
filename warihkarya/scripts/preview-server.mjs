import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from '../dist/server/entry-server.js';

const root = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const known = new Set(ROUTES.map((route) => route.path));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp' };

async function serveFile(res, file, status = 200) {
  const info = await stat(file);
  if (!info.isFile()) throw new Error('not_file');
  res.writeHead(status, {
    'Content-Type': types[extname(file)] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  try {
    if (!req.url || !['GET', 'HEAD'].includes(req.method || '')) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method Not Allowed');
      return;
    }
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { res.writeHead(400).end('Bad Request'); return; }
    if (pathname.includes('\\') || pathname.includes('\0')) { res.writeHead(400).end('Bad Request'); return; }
    if (pathname === '/robots.txt' || pathname === '/sitemap.xml' || pathname === '/manus-routes.json' || pathname === '/favicon.svg' || pathname === '/og-warihkarya.svg' || pathname === '/og-warihkarya.png') {
      await serveFile(res, join(root, pathname.slice(1)));
      return;
    }
    if (pathname.startsWith('/assets/')) {
      const file = resolve(root, `.${normalize(pathname)}`);
      if (!file.startsWith(`${root}/`)) { res.writeHead(403).end('Forbidden'); return; }
      await serveFile(res, file, req.method === 'HEAD' ? 200 : 200);
      return;
    }
    const clean = pathname === '/' ? '/' : `/${pathname.split('/').filter(Boolean).join('/')}/`;
    if (known.has(clean)) {
      if (pathname !== clean && pathname !== '/') { res.writeHead(308, { Location: `${clean}${new URL(req.url, 'http://localhost').search}` }).end(); return; }
      const file = clean === '/' ? join(root, 'index.html') : join(root, ...clean.split('/').filter(Boolean), 'index.html');
      await serveFile(res, file);
      return;
    }
    await serveFile(res, join(root, '404.html'), 404);
  } catch {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => console.log(`WarihKarya preview listening on 0.0.0.0:${port}`));
