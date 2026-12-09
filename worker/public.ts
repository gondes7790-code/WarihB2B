import type { Article, Env } from './types.ts';
import { PILLARS } from './types.ts';
import { esc, renderMarkdown } from './md.ts';
import { getPublished, listPublished } from './articles.ts';
import { directorySitemapUrls } from './directory.ts';

const PILLAR_LABEL: Record<string, string> = { 'software-reviews': 'Software Reviews', 'cost-guides': 'Cost Guides', 'templates-tools': 'Templates & Tools', industries: 'Industries' };
const ld = (d: unknown) => `<script type="application/ld+json">${JSON.stringify(d).replaceAll('<', '\\u003c')}</script>`;
let shellCache: { head: string; header: string; footer: string; at: number } | null = null;

/** Reuse the real stylesheet, header, and footer from the prerendered home page so dynamic pages match the static site. */
async function shell(env: Env) {
  if (shellCache && Date.now() - shellCache.at < 300_000) return shellCache;
  let html = '';
  try { if (env.ASSETS) html = await (await env.ASSETS.fetch(new Request(env.SITE_ORIGIN + '/'))).text(); } catch { /* fall back below */ }
  const links = (html.match(/<link[^>]+(stylesheet|preconnect)[^>]*>/gi) || []).join('\n');
  const header = html.match(/<a class="skip-link"[\s\S]*?<\/header>/i)?.[0] || '<header class="site-header"><div class="header-inner"><a class="brand" href="/">WarihKarya</a></div></header>';
  const footer = html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/i)?.[0] || '<footer class="site-footer"><div class="footer-bottom"><span>© WarihKarya</span></div></footer>';
  shellCache = { head: links, header, footer, at: Date.now() }; return shellCache;
}
export const resetShellCache = () => { shellCache = null; };

const dateText = (iso: string | null) => iso ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso)) : '';
const minutes = (md: string) => Math.max(1, Math.ceil(md.split(/\s+/).filter(Boolean).length / 200));

export async function page(env: Env, opts: { title: string; description: string; path: string; body: string; indexable: boolean; jsonld?: unknown[] }) {
  const s = await shell(env); const url = env.SITE_ORIGIN + opts.path;
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(opts.title)}</title><meta name="description" content="${esc(opts.description)}">
<meta name="robots" content="${opts.indexable ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">
${opts.indexable ? `<link rel="canonical" href="${esc(url)}">` : ''}
<meta property="og:type" content="article"><meta property="og:title" content="${esc(opts.title)}"><meta property="og:description" content="${esc(opts.description)}">${opts.indexable ? `<meta property="og:url" content="${esc(url)}">` : ''}
<meta property="og:image" content="${esc(env.SITE_ORIGIN)}/og-warihkarya.png"><meta name="twitter:card" content="summary_large_image">
${s.head}${(opts.jsonld || []).map(ld).join('')}<script src="/beacon.js" defer></script></head><body>
<div id="root">${s.header}<main id="main">${opts.body}</main>${s.footer}</div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': opts.indexable ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' : 'no-store' } });
}

export function articleBody(a: Article, authorName: string, preview: boolean) {
  const { html, headings } = renderMarkdown(a.body_md);
  const updated = dateText(a.verified_at ? a.verified_at + 'T00:00:00Z' : a.published_at);
  const toc = headings.map((h) => `<a href="#${esc(h.id)}">${esc(h.text)}</a>`).join('');
  return `<section class="page-intro"><div class="container article-head">
<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/${a.pillar}/">${esc(PILLAR_LABEL[a.pillar])}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(a.title)}</span></nav>
${preview ? '<p class="article-disclosure"><b>Preview</b> Not public. Status: ' + esc(a.status) + '.</p>' : ''}
<h1>${esc(a.title)}</h1><p class="byline">${esc(authorName)} · Updated ${esc(updated)} · ${minutes(a.body_md)} min read</p></div></section>
<section class="container article-layout"><article class="article-content">
<section id="summary" class="summary-box"><h2>Executive summary</h2><p>${esc(a.summary)}</p></section>
${html}
<div class="article-disclosure"><b>Methodology and disclosure</b><p>Read our <a href="/methodology/">methodology</a>, <a href="/editorial-policy/">editorial policy</a>, and <a href="/affiliate-disclosure/">affiliate disclosure</a>.</p></div>
</article><aside class="article-aside"><nav class="toc" aria-label="On this page"><span class="sidebar-label">ON THIS PAGE</span><a href="#summary">Executive summary</a>${toc}</nav>
<div class="related-card"><span class="sidebar-label">RELATED RESOURCE</span><b>Calculate your software ROI</b><p>Test your own assumptions in your browser.</p><a class="button-primary" href="/templates-tools/roi-calculator/">Open ROI calculator</a></div></aside></section>`;
}

export async function renderArticle(env: Env, a: Article, preview = false) {
  const author = (await env.DB.prepare('SELECT name FROM authors WHERE id = ?').bind(a.author_id).first<{ name: string }>())?.name || 'WarihKarya Editorial Team';
  const url = `${env.SITE_ORIGIN}/${a.pillar}/${a.slug}/`;
  const section = a.category_id ? (await env.DB.prepare('SELECT name FROM categories WHERE id = ?').bind(a.category_id).first<{ name: string }>())?.name : undefined;
  const keywords = (await env.DB.prepare('SELECT t.name FROM article_tags x JOIN tags t ON t.id = x.tag_id WHERE x.article_id = ? ORDER BY t.name').bind(a.id).all<{ name: string }>()).results.map((t) => t.name);
  const jsonld = preview ? [] : [
    { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.seo_description || a.summary, mainEntityOfPage: url, ...(section ? { articleSection: section } : {}), ...(keywords.length ? { keywords: keywords.join(', ') } : {}),
      datePublished: a.published_at, dateModified: a.verified_at || a.published_at, author: { '@type': 'Organization', name: author }, publisher: { '@type': 'Organization', name: 'WarihKarya', url: env.SITE_ORIGIN + '/' } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: env.SITE_ORIGIN + '/' }, { '@type': 'ListItem', position: 2, name: PILLAR_LABEL[a.pillar], item: `${env.SITE_ORIGIN}/${a.pillar}/` }, { '@type': 'ListItem', position: 3, name: a.title, item: url }] },
  ];
  return page(env, { title: a.seo_title || `${a.title} | WarihKarya`, description: a.seo_description || a.summary, path: `/${a.pillar}/${a.slug}/`, body: articleBody(a, author, preview), indexable: !preview, jsonld });
}

/** Returns a Response for dynamic article routes, or null to let static assets (prerendered pages) answer. */
export async function publicRoute(req: Request, env: Env, pathname: string): Promise<Response | null> {
  const m = pathname.match(/^\/([a-z-]+)\/([a-z0-9-]+)\/?$/);
  if (m && (PILLARS as readonly string[]).includes(m[1])) {
    const a = await getPublished(env.DB, m[1], m[2]);
    if (!a) return null;
    if (!pathname.endsWith('/')) return Response.redirect(`${env.SITE_ORIGIN}/${a.pillar}/${a.slug}/`, 301);
    return renderArticle(env, a);
  }
  const hub = pathname.match(/^\/([a-z-]+)\/?$/);
  if (hub && (PILLARS as readonly string[]).includes(hub[1]) && req.method === 'GET') {
    const rows = await listPublished(env.DB, hub[1]);
    if (!rows.length) return null; // static hub page stays as-is
    const base = env.ASSETS ? await env.ASSETS.fetch(new Request(`${env.SITE_ORIGIN}/${hub[1]}/`)) : null;
    if (!base || !base.ok) return null;
    const html = (await base.text()).replace('</main>', () => `<section class="container page-content"><h2>Latest articles</h2><div class="card-grid cols-3">${rows.map((r) =>
      `<a class="card" href="/${r.pillar}/${esc(r.slug)}/"><span class="badge">${esc(PILLAR_LABEL[r.pillar])}</span><h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><span class="arrow-link">Read article<span aria-hidden="true">→</span></span></a>`).join('')}</div></section></main>`);
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  }
  return null;
}

export async function sitemap(env: Env) {
  let base = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n';
  try { if (env.ASSETS) { const r = await env.ASSETS.fetch(new Request(env.SITE_ORIGIN + '/sitemap.xml')); if (r.ok) base = await r.text(); } } catch { /* use empty base */ }
  const rows = await listPublished(env.DB); const dir = await directorySitemapUrls(env);
  const extra = [...rows.map((r) => `  <url><loc>${esc(env.SITE_ORIGIN)}/${r.pillar}/${esc(r.slug)}/</loc><lastmod>${esc(r.verified_at || (r.published_at || '').slice(0, 10))}</lastmod></url>`), ...(dir ? [dir] : [])].join('\n');
  return new Response(base.replace('</urlset>', () => `${extra}\n</urlset>`), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
