import type { Env } from './types.ts';
import { esc } from './md.ts';
import { page } from './public.ts';
import { publicVendor, publicVendors } from './vendors.ts';
import { publicComparison, publicComparisons } from './comparisons.ts';

// Public HTML for vendors (/vendors/) and comparisons (/compare/). Facts only: no rating, score, rank, Product or Review markup.
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const crumbs = (env: Env, items: [string, string][]) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: env.SITE_ORIGIN + path })) });
const nav = (items: [string, string | null][]) => `<nav class="breadcrumbs" aria-label="Breadcrumb">${items.map(([t, h], i) =>
  (i ? '<span aria-hidden="true">/</span>' : '') + (h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`)).join('')}</nav>`;
const head = (n: string, h1: string, lede: string) => `<section class="page-intro"><div class="container article-head">${n}<h1>${esc(h1)}</h1>${lede ? `<p class="byline">${esc(lede)}</p>` : ''}</div></section>`;
const ext = (url: unknown, text: string) => `<a href="${esc(url)}" rel="noopener noreferrer nofollow">${esc(text)}</a>`;
const money = (p: Record<string, unknown>) => p.price_amount === null || p.price_amount === undefined ? 'Contact vendor' : `${esc(p.currency)} ${esc(p.price_amount)}${p.unit ? ' ' + esc(p.unit) : ''}`;
const PERIOD: Record<string, string> = { month: 'per month', year: 'per year', one_time: 'one time', custom: 'custom' };
const DISCLAIMER = 'Prices and features change. Figures come from the linked sources on the dates shown; confirm with the vendor before buying. See our <a href="/methodology/">methodology</a> and <a href="/affiliate-disclosure/">affiliate disclosure</a>.';

export async function directoryRoute(env: Env, pathname: string): Promise<Response | null> {
  let m = pathname.match(/^\/vendors\/?$/);
  if (m) {
    const rows = await publicVendors(env);
    const body = head(nav([['Home', '/'], ['Vendors', null]]), 'Software vendors', 'Facts and sourced pricing only. We publish no ratings or scores.') +
      `<section class="container page-content">${rows.length ? `<div class="card-grid cols-3">${rows.map((v) => `<a class="card" href="/vendors/${esc(v.slug)}/"><h3>${esc(v.name)}</h3><p>${esc(v.summary)}</p><span class="arrow-link">View vendor<span aria-hidden="true">→</span></span></a>`).join('')}</div>` : '<p>No vendors have been published yet.</p>'}</section>`;
    return page(env, { title: 'Software vendors | WarihKarya', description: 'Software vendors with sourced, dated pricing facts.', path: '/vendors/', body, indexable: rows.length > 0, jsonld: [crumbs(env, [['Home', '/'], ['Vendors', '/vendors/']])] });
  }
  m = pathname.match(new RegExp(`^/vendors/(${SLUG})/?$`));
  if (m) {
    const v = await publicVendor(env, m[1]); if (!v) return null;
    if (!pathname.endsWith('/')) return Response.redirect(`${env.SITE_ORIGIN}/vendors/${v.slug}/`, 301);
    const checked = v.pricing.map((p) => String(p.verified_at)).sort()[0];
    const table = v.pricing.length ? `<div class="table-wrap" tabIndex="0" role="region" aria-label="Pricing"><table><thead><tr><th scope="col">Plan</th><th scope="col">Price</th><th scope="col">Billing</th><th scope="col">Notes</th><th scope="col">Source</th><th scope="col">Checked</th></tr></thead><tbody>${v.pricing.map((p) =>
      `<tr><th scope="row">${esc(p.plan_name)}</th><td>${money(p)}</td><td>${esc(PERIOD[String(p.billing_period)] ?? p.billing_period)}</td><td>${esc(p.notes)}</td><td>${ext(p.source_url, 'Source')}</td><td>${esc(p.verified_at)}</td></tr>`).join('')}</tbody></table></div>` : '<p>No pricing has been verified for this vendor yet.</p>';
    const body = head(nav([['Home', '/'], ['Vendors', '/vendors/'], [String(v.name), null]]), String(v.name), checked ? `Pricing last checked ${checked}` : '') +
      `<section class="container page-content"><section class="summary-box"><h2>Summary</h2><p>${esc(v.summary)}</p>${v.website_url ? `<p>Vendor website: ${ext(v.website_url, String(v.website_url))}</p>` : ''}</section><h2>Pricing</h2>${table}<div class="article-disclosure"><b>Disclaimer</b><p>${DISCLAIMER}</p></div></section>`;
    return page(env, { title: `${v.name} pricing facts | WarihKarya`, description: String(v.summary).slice(0, 160), path: `/vendors/${v.slug}/`, body, indexable: true, jsonld: [crumbs(env, [['Home', '/'], ['Vendors', '/vendors/'], [String(v.name), `/vendors/${v.slug}/`]])] });
  }
  m = pathname.match(/^\/compare\/?$/);
  if (m) {
    const rows = await publicComparisons(env);
    const body = head(nav([['Home', '/'], ['Comparisons', null]]), 'Software comparisons', 'Side-by-side facts, each with a source and a check date.') +
      `<section class="container page-content">${rows.length ? `<div class="card-grid cols-3">${rows.map((c) => `<a class="card" href="/compare/${esc(c.slug)}/"><h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p><span class="arrow-link">Open comparison<span aria-hidden="true">→</span></span></a>`).join('')}</div>` : '<p>No comparisons have been published yet.</p>'}</section>`;
    return page(env, { title: 'Software comparisons | WarihKarya', description: 'Side-by-side software comparisons with sourced, dated facts.', path: '/compare/', body, indexable: rows.length > 0, jsonld: [crumbs(env, [['Home', '/'], ['Comparisons', '/compare/']])] });
  }
  m = pathname.match(new RegExp(`^/compare/(${SLUG})/?$`));
  if (m) {
    const c = await publicComparison(env, m[1]); if (!c) return null;
    if (!pathname.endsWith('/')) return Response.redirect(`${env.SITE_ORIGIN}/compare/${c.slug}/`, 301);
    const table = `<div class="table-wrap" tabIndex="0" role="region" aria-label="${esc(c.title)}"><table class="vendor-table"><thead><tr><th scope="col">Criterion</th>${c.products.map((p) => `<th scope="col"><a href="/vendors/${esc(p.slug)}/">${esc(p.name)}</a></th>`).join('')}</tr></thead><tbody>${c.criteria.map((k, i) =>
      `<tr><th scope="row">${esc(k)}</th>${c.products.map((p) => { const x = p.cells[i]; return `<td>${esc(x.value)}<br><small>${ext(x.source_url, 'Source')} · checked ${esc(x.verified_at)}</small></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    const body = head(nav([['Home', '/'], ['Comparisons', '/compare/'], [c.title, null]]), c.title, c.checked_at ? `Oldest fact checked ${c.checked_at}` : '') +
      `<section class="container page-content"><section class="summary-box"><h2>Summary</h2><p>${esc(c.summary)}</p></section><h2>Comparison</h2>${table}<h2>Methodology</h2><p>${esc(c.methodology)}</p><div class="article-disclosure"><b>Disclaimer</b><p>${esc(c.disclaimer)} See our <a href="/methodology/">methodology</a> and <a href="/affiliate-disclosure/">affiliate disclosure</a>.</p></div></section>`;
    return page(env, { title: `${c.title} | WarihKarya`, description: c.summary.slice(0, 160), path: `/compare/${c.slug}/`, body, indexable: true, jsonld: [crumbs(env, [['Home', '/'], ['Comparisons', '/compare/'], [c.title, `/compare/${c.slug}/`]])] });
  }
  return null;
}

/** Sitemap entries for published vendors and comparisons. */
export async function directorySitemapUrls(env: Env): Promise<string> {
  const v = await publicVendors(env); const c = await publicComparisons(env);
  const u = (p: string) => `  <url><loc>${esc(env.SITE_ORIGIN)}${p}</loc></url>`;
  return [...(v.length ? [u('/vendors/')] : []), ...v.map((x) => u(`/vendors/${x.slug}/`)), ...(c.length ? [u('/compare/')] : []), ...c.map((x) => u(`/compare/${x.slug}/`))].join('\n');
}
