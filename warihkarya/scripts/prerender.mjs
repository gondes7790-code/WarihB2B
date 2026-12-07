import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist');
const { PAGES, ROUTES, SITE_ORIGIN, LAST_REVIEWED_ISO, renderPage } = await import('../dist/server/entry-server.js');
const shell = await readFile(join(out, 'index.html'), 'utf8');

const esc = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;

const organization = { '@type': 'Organization', '@id': `${SITE_ORIGIN}/#organization`, name: 'WarihKarya', url: `${SITE_ORIGIN}/`, logo: `${SITE_ORIGIN}/favicon.svg` };
const website = { '@type': 'WebSite', '@id': `${SITE_ORIGIN}/#website`, url: `${SITE_ORIGIN}/`, name: 'WarihKarya', publisher: { '@id': `${SITE_ORIGIN}/#organization` },
  potentialAction: { '@type': 'SearchAction', target: `${SITE_ORIGIN}/search/?q={search_term_string}`, 'query-input': 'required name=search_term_string' } };

function structuredData(page) {
  const url = `${SITE_ORIGIN}${page.path}`;
  const blocks = [];
  if (page.path === '/') blocks.push({ '@context': 'https://schema.org', '@graph': [organization, website] });
  if (page.path !== '/' && page.path !== '/404/') {
    const trail = [{ name: 'Home', url: `${SITE_ORIGIN}/` }];
    if (page.parent) trail.push({ name: page.parent.label, url: `${SITE_ORIGIN}${page.parent.path}` });
    trail.push({ name: page.parent ? page.heading : page.eyebrow, url });
    blocks.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: t.url })) });
  }
  // Article markup only for editorial framework pages. No Product/Review/rating markup: no vendor data exists.
  if (page.kind === 'topic') {
    blocks.push({ '@context': 'https://schema.org', '@type': 'Article', headline: page.heading, description: page.description, mainEntityOfPage: url,
      dateModified: LAST_REVIEWED_ISO, author: { '@id': `${SITE_ORIGIN}/#organization` }, publisher: { '@id': `${SITE_ORIGIN}/#organization` } });
  }
  return blocks.map(jsonLd).join('\n    ');
}

function buildHtml(page, body) {
  const url = `${SITE_ORIGIN}${page.path}`;
  const image = `${SITE_ORIGIN}/og-warihkarya.png`;
  let html = shell;
  const set = (rx, value) => { html = html.replace(rx, value); };
  set(/<title>.*?<\/title>/is, `<title>${esc(page.title)}</title>`);
  set(/<meta name="description"[^>]*>/i, `<meta name="description" content="${esc(page.description)}" />`);
  set(/<meta name="robots"[^>]*>/i, `<meta name="robots" content="${page.indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow'}" />`);
  set(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${esc(url)}" />`);
  set(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${esc(page.title)}" />`);
  set(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${esc(page.description)}" />`);
  set(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${esc(url)}" />`);
  set(/<meta property="og:image"[^>]*>/i, `<meta property="og:image" content="${image}" />`);
  set(/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${esc(page.title)}" />`);
  set(/<meta name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${esc(page.description)}" />`);
  set(/<meta name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${image}" />`);
  if (page.path === '/404/') {
    set(/<link rel="canonical"[^>]*>\s*/i, '');
    set(/<meta property="og:url"[^>]*>\s*/i, '');
  }
  html = html.replace('<!--head-extra-->', structuredData(page));
  if (!html.includes('<!--ssr-outlet-->')) throw new Error('index.html is missing the <!--ssr-outlet--> marker.');
  return html.replace('<!--ssr-outlet-->', () => body);
}

for (const page of PAGES) {
  const file = page.path === '/' ? join(out, 'index.html') : join(out, ...page.path.split('/').filter(Boolean), 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, buildHtml(page, renderPage(page.path)));
}

const notFound = { path: '/404/', title: 'Page Not Found | WarihKarya', description: 'The page you are looking for is not available. Return to WarihKarya business resources.', indexable: false };
await writeFile(join(out, '404.html'), buildHtml(notFound, renderPage('/__not-found__/')));

const entries = PAGES.filter((p) => p.indexable).map((p) => `  <url><loc>${SITE_ORIGIN}${p.path}</loc>${p.kind === 'home' || p.kind === 'policy' ? '' : `<lastmod>${LAST_REVIEWED_ISO}</lastmod>`}</url>`).join('\n');
await writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`);
await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /search/\nDisallow: /admin/\nDisallow: /api/\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`);
const manifest = `${JSON.stringify({ routes: ROUTES }, null, 2)}\n`;
await writeFile(join(out, 'manus-routes.json'), manifest);
await writeFile(join(root, 'public', 'manus-routes.json'), manifest);
console.log(`Prerendered ${PAGES.length} routes, sitemap (${PAGES.filter((p) => p.indexable).length} URLs), robots.txt, 404.html, and /manus-routes.json.`);
