// WarihKarya admin shell: layout, hash router, overview and activity log. Screens live in the v-*.js modules.
import { $, h, icon, logo, loader, api, say, setOnExpire, dirty, nav, confirmLeave, status, fmtDateTime, timeAgo, actionText, PILLAR_NAME } from './lib.js';
import { daysSince, STALE_DAYS } from './fields.js';
import { articleList, articleEdit } from './v-articles.js';
import { vendorList, vendorEdit, comparisonList, comparisonEdit } from './v-vendors.js';
import { taxonomy, media } from './v-library.js';
import { promptBuilder } from './v-prompt.js';
import { stats, sparkline, fmtNum, delta } from './v-stats.js';

const NAV = { overview: ['Overview', 'dash'], stats: ['Visitors', 'chart'], articles: ['Articles', 'doc'], vendors: ['Vendors', 'building'], comparisons: ['Comparisons', 'scale'], taxonomy: ['Taxonomy', 'tag'], media: ['Media', 'image'], prompt: ['Prompt Builder', 'spark'], activity: ['Activity log', 'clock'] };
const GROUPS = [['Main', ['overview', 'stats']], ['Content', ['articles', 'vendors', 'comparisons', 'taxonomy', 'media', 'prompt']], ['System', ['activity']]];
const routes = { overview: [overview], stats: [stats], articles: [articleList, articleEdit], vendors: [vendorList, vendorEdit], comparisons: [comparisonList, comparisonEdit], taxonomy: [taxonomy], media: [media], prompt: [promptBuilder], activity: [activity] };

const parse = () => { const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?'); const [sec, id] = path.split('/'); return { sec: routes[sec] ? sec : 'overview', id: id || null, query: new URLSearchParams(query) }; };

function traffic(t) {
  if (!t) return null;
  const dl = (k) => { const x = delta(t.current[k], t.previous[k]); return x ? h('small', { class: x.up ? 'up' : 'down' }, `${x.t} vs previous 7 days`) : h('small', { class: 'dim' }, '\u00a0'); };
  const num = (label, k) => h('div', { class: 'tn' }, h('small', { class: 'dim' }, label), h('b', {}, fmtNum(t.current[k])), dl(k));
  return h('section', { class: 'card2 traffic' }, h('h2', {}, icon('chart'), 'Visitors, last 7 days', h('a', { class: 'lnk more', href: '#/stats' }, 'Details')),
    t.error ? h('p', { class: 'note-box', role: 'alert' }, t.error) : [
      !t.collecting ? h('p', { class: 'note-box' }, 'ANALYTICS_SALT is not set, so no visits are being measured.') : null,
      h('div', { class: 'tr3' }, num('Visitors (estimate)', 'visitors'), num('Pageviews', 'pageviews'), num('Sessions', 'sessions'), t.series.length ? h('div', { class: 'tn sp' }, sparkline(t.series)) : null)]);
}

async function overview() {
  const d = await api('GET', 'summary'); const n = (o, k) => o[k] || 0; const dr = (c) => `${c} draft${c === 1 ? '' : 's'}`;
  const kpi = (label, value, sub, tone, ic, href) => h('a', { class: 'kpi ' + tone, href }, h('div', { class: 'kh' }, h('small', {}, label), h('span', { class: 'chip' }, icon(ic))), h('b', {}, value), h('small', { class: 'sub2' }, sub));
  const attention = [];
  for (const a of d.in_review) attention.push(h('li', {}, h('a', { href: '#/articles/' + a.id }, a.title), h('small', { class: 'dim' }, `Waiting for review \u00b7 ${timeAgo(a.updated_at)}`), status('in_review')));
  for (const a of d.stale_articles) attention.push(h('li', {}, h('a', { href: '#/articles/' + a.id }, a.title), h('small', { class: 'dim' }, a.verified_at ? `Facts last verified ${daysSince(a.verified_at)} days ago` : 'No verified date'), h('span', { class: 'tag pill warn' }, 're-check')));
  for (const p of d.stale_prices) attention.push(h('li', {}, h('a', { href: '#/vendors/' + p.vendor_id }, `${p.vendor_name} \u2014 ${p.plan_name}`), h('small', { class: 'dim' }, `Price checked ${daysSince(p.verified_at)} days ago`), h('span', { class: 'tag pill warn' }, 're-check')));
  return [
    h('div', { class: 'ph' }, h('div', {}, h('h1', {}, 'Overview'), h('p', {}, 'Content health for warihkarya.com: what is live, what waits for review, and which facts or prices are due for a re-check.')),
      h('div', { class: 'qa' }, h('a', { class: 'btn', href: '#/articles/new' }, icon('plus', 14), 'New article'), h('a', { class: 'btn dk', href: '#/prompt' }, icon('spark', 14), 'Prompt Builder'))),
    h('div', { class: 'kpis' },
      kpi('Published articles', n(d.articles, 'published'), dr(n(d.articles, 'draft')), 'mint', 'doc', '#/articles?status=published'),
      kpi('In review', n(d.articles, 'in_review'), 'waiting for a decision', 'sand', 'check2', '#/articles?status=in_review'),
      kpi('Vendors published', n(d.vendors, 'published'), dr(n(d.vendors, 'draft')), 'sky', 'building', '#/vendors'),
      kpi('Comparisons published', n(d.comparisons, 'published'), dr(n(d.comparisons, 'draft')), 'lilac', 'scale', '#/comparisons'),
      kpi('Media files', d.media, 'in the library', 'rose', 'image', '#/media')),
    traffic(d.traffic),
    h('div', { class: 'cols' },
      h('section', { class: 'card2' }, h('h2', {}, icon('alert'), 'Needs attention'), attention.length ? h('ul', { class: 'plain' }, attention) : h('p', { class: 'empty' }, `Nothing is waiting. Facts and prices younger than ${STALE_DAYS} days, and no article is stuck in review.`)),
      h('section', { class: 'card2' }, h('h2', {}, icon('clock'), 'Recently edited'), d.recent.length ? h('ul', { class: 'plain' }, d.recent.map((a) => h('li', {}, h('a', { href: '#/articles/' + a.id }, a.title), h('small', { class: 'dim' }, `${PILLAR_NAME[a.pillar] || a.pillar} \u00b7 ${timeAgo(a.updated_at)}`), status(a.status)))) : h('p', { class: 'empty' }, 'No articles yet. Start with the Prompt Builder or write one directly.'))),
    h('section', { class: 'card2 rules' }, h('h2', {}, icon('shield'), 'Editorial rules this admin enforces'),
      h('ul', {}, h('li', {}, 'No ratings, scores or rankings. Vendors and comparisons hold sourced facts only.'), h('li', {}, 'Every price row and comparison fact needs a source URL and the date it was checked.'),
        h('li', {}, 'An article cannot be published without a summary, an SEO description, a body and a verified date.'), h('li', {}, `Facts older than ${STALE_DAYS} days are flagged here until they are re-checked.`))),
  ];
}

async function activity() {
  const { items } = await api('GET', 'logs?limit=150');
  return [h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, 'Activity log'), h('p', { class: 'dim' }, 'The latest 150 changes made through the admin.'))),
    items.length ? h('div', { class: 'tbl-w' }, h('table', {}, h('thead', {}, h('tr', {}, ['When', 'Who', 'Action', 'Target'].map((t) => h('th', {}, t)))),
      h('tbody', {}, items.map((l) => h('tr', {}, h('td', {}, fmtDateTime(l.created_at)), h('td', {}, l.actor), h('td', {}, actionText(l.action)), h('td', { class: 'mono' }, l.target)))))) : h('p', { class: 'empty' }, 'Nothing has been changed yet.')];
}

let me = null; let drawer = false; let skip = false; let ticket = 0;
const side = () => h('nav', { 'aria-label': 'Admin' }, GROUPS.map(([label, keys]) => h('div', { class: 'ng' }, h('div', { class: 'cap' }, label), keys.map((k) => h('a', { class: 'ni', href: '#/' + k, 'data-k': k }, icon(NAV[k][1]), h('span', {}, NAV[k][0]))))));
function mark() { const { sec } = parse(); document.querySelectorAll('.ni').forEach((a) => { const on = a.dataset.k === sec; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }

async function route() {
  const t = ++ticket; const { sec, id, query } = parse(); const view = $('#view'); mark(); closeDrawer(); say(''); dirty.on = false;
  view.replaceChildren(loader());
  try { const r = routes[sec]; const out = await (id && r[1] ? r[1](id, query) : r[0](null, query)); if (t === ticket) view.replaceChildren(...[out].flat().filter(Boolean)); }
  catch (e) { if (t === ticket) { view.replaceChildren(h('h1', {}, 'Something went wrong')); say(e.message, true); } }
  if (t === ticket) scrollTo(0, 0);
}
function closeDrawer() { drawer = false; $('#drawer')?.remove(); }
function openDrawer() { if (drawer) return closeDrawer(); drawer = true; const d = h('div', { class: 'drawer', id: 'drawer' }, h('div', { class: 'shade', onclick: closeDrawer }), h('div', { class: 'sheet2' }, side(), h('a', { class: 'g wide', href: signOutHref() }, 'Sign out'))); document.body.append(d); mark(); }
const signOutHref = () => `/cdn-cgi/access/logout?returnTo=${encodeURIComponent(location.origin + '/')}`;

function shell() {
  const initials = (me.email || 'A').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  document.getElementById('root').replaceChildren(h('div', { id: 'app' },
    h('header', { class: 'top' }, h('div', { class: 'tl' }, h('button', { type: 'button', class: 'ib menu', 'aria-label': 'Menu', onclick: openDrawer }, icon('menu', 20)), h('a', { class: 'brand', href: '#/overview' }, logo(30), h('b', {}, 'WarihKarya'), h('span', { class: 'adm' }, 'Admin'))),
      h('div', { class: 'tr' }, h('a', { class: 'soft', href: '/', target: '_blank', rel: 'noopener' }, h('span', {}, 'View site'), icon('ext', 14)), h('div', { class: 'who' }, h('span', { class: 'av' }, initials), h('div', {}, h('b', {}, me.email), h('small', {}, icon('shield', 12), 'Administrator'))),
        h('a', { class: 'ib signout', href: signOutHref(), title: 'Sign out', 'aria-label': 'Sign out' }, icon('out', 18)))),
    h('div', { class: 'body' }, h('aside', { class: 'side' }, side(), h('div', { class: 'foot' }, h('b', {}, 'WarihKarya CMS'), h('span', {}, 'Articles, vendors, sourced comparisons and media in one place.'))),
      h('main', {}, h('div', { class: 'wrap' }, h('div', { id: 'msg', role: 'status', 'aria-live': 'polite' }), h('div', { id: 'view' }))))));
}
function gate(text) { document.getElementById('root').replaceChildren(h('main', { class: 'solo' }, h('div', { class: 'gate' }, logo(40), h('p', { class: 'bad-box', role: 'alert' }, text), h('div', { class: 'row' }, h('button', { class: 'g', onclick: () => location.reload() }, 'Try again'), h('a', { class: 'g btn-s', href: signOutHref() }, 'Sign out of Cloudflare Access'))))); }

setOnExpire(() => gate('Your Cloudflare Access session is not active. Reload the page to sign in again.'));
addEventListener('beforeunload', (e) => { if (dirty.on) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { const form = document.querySelector('form[data-save]'); if (form) { e.preventDefault(); form.requestSubmit(); } } });
addEventListener('hashchange', () => { if (skip) { skip = false; return; } if (!confirmLeave()) { skip = true; location.hash = nav.current; return; } nav.current = location.hash; route(); });

document.getElementById('root').replaceChildren(loader('Loading admin'));
api('GET', 'me').then((m) => { me = m; shell(); route(); }).catch((e) => gate(e.message || 'Admin access is not verified.'));
