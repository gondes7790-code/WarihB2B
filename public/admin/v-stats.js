// Visitor statistics screen (first-party analytics). Data: GET /api/admin/analytics/summary. Charts are plain SVG, no library.
import { h, icon, api, loader } from './lib.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); for (const c of kids) if (c) e.append(c); return e; };
export const fmtNum = (n) => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
export const delta = (cur, prev) => { if (!prev) return cur ? { t: 'new', up: true } : null; const p = ((cur - prev) / prev) * 100; return { t: `${p >= 0 ? '+' : '\u2212'}${Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0)}%`, up: p >= 0 }; };
const jakartaDay = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(+new Date(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dayLabel = (d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const PRESETS = [['Today', 0], ['7 days', 6], ['30 days', 29], ['90 days', 89]];
const SECTIONS = [['', 'All sections'], ['software-reviews', 'Software Reviews'], ['cost-guides', 'Cost Guides'], ['templates-tools', 'Templates & Tools'], ['industries', 'Industries'], ['vendors', 'Vendors'], ['compare', 'Comparisons']];
const METRIC = { visitors: 'Visitors', pageviews: 'Pageviews', sessions: 'Sessions' };
const DEVICE = { mobile: 'Mobile', desktop: 'Desktop', tablet: 'Tablet' };
const country = (c) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c) || c; } catch { return c; } };

/** Small trend line used on the Overview. */
export function sparkline(series, key = 'visitors', w = 220, hgt = 44) {
  const max = Math.max(1, ...series.map((x) => x[key])), step = series.length > 1 ? w / (series.length - 1) : w;
  const pts = series.map((x, i) => `${(i * step).toFixed(1)},${(hgt - 4 - (x[key] / max) * (hgt - 8)).toFixed(1)}`).join(' ');
  return s('svg', { viewBox: `0 0 ${w} ${hgt}`, class: 'spark', role: 'img', 'aria-label': `${METRIC[key]} per day` }, s('polyline', { points: pts, fill: 'none', stroke: 'var(--sky-d)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
}

function lineChart(label, data, prev) {
  const W = 720, H = 240, L = 44, R = 12, T = 12, B = 28, all = [...data.map((d) => d.value), ...(prev || []).map((d) => d.value)];
  const max = Math.max(1, ...all), top = max <= 4 ? 4 : Math.ceil(max / 4) * 4, n = data.length, x = (i) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : (W - L - R) / 2), y = (v) => T + (1 - v / top) * (H - T - B);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${label} per day` });
  for (let i = 0; i <= 4; i++) { const v = (top / 4) * i, yy = y(v); svg.append(s('line', { x1: L, x2: W - R, y1: yy, y2: yy, stroke: 'var(--line)' }), Object.assign(s('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end', class: 'ax' }), { textContent: fmtNum(v) })); }
  const ticks = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1];
  for (const i of ticks) svg.append(Object.assign(s('text', { x: x(i), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', class: 'ax' }), { textContent: dayLabel(data[i].day) }));
  if (prev && prev.length === n && n > 1) svg.append(s('polyline', { points: prev.map((d, i) => `${x(i)},${y(d.value)}`).join(' '), fill: 'none', stroke: 'var(--muted)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
  if (n > 1) { svg.append(s('polygon', { points: `${x(0)},${y(0)} ${data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ')} ${x(n - 1)},${y(0)}`, fill: 'var(--p-sky)', opacity: '.7' }), s('polyline', { points: data.map((d, i) => `${x(i)},${y(d.value)}`).join(' '), fill: 'none', stroke: 'var(--sky-d)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' })); }
  data.forEach((d, i) => svg.append(s('circle', { cx: x(i), cy: y(d.value), r: n > 45 ? 2 : 3.5, fill: 'var(--sky-d)' }, Object.assign(s('title'), { textContent: `${dayLabel(d.day)}: ${fmtNum(d.value)} ${label.toLowerCase()}` }))));
  return svg;
}
const bars = (unit, rows) => rows.length ? h('ul', { class: 'bars' }, rows.map((r) => h('li', {}, h('div', { class: 'bl' }, h('span', {}, r.label), h('b', {}, `${fmtNum(r.value)} ${unit} \u00b7 ${r.pct}%`)), h('div', { class: 'bt' }, h('i', { style: `width:${Math.max(2, Math.min(100, r.pct))}%` }))))) : h('p', { class: 'dim' }, 'No data in this range.');
const list = (rows) => rows.length ? h('ul', { class: 'plain' }, rows.map(([a, b]) => h('li', {}, h('span', {}, a), h('b', {}, fmtNum(b))))) : h('p', { class: 'dim' }, 'No data in this range.');

export async function stats() {
  const today = jakartaDay();
  const st = { from: addDays(today, -6), to: today, cmp: true, section: '', path: '', metric: 'visitors', preset: 6 };
  const body = h('div', { class: 'stat-body' }), head = h('div', { class: 'ph-head' });
  let ticket = 0;

  const filters = () => {
    const date = (name, val, extra) => h('input', { type: 'date', value: val, 'aria-label': name, ...extra, onchange: (e) => { if (e.target.value) { st[name === 'From' ? 'from' : 'to'] = e.target.value; st.preset = -1; load(); filters.redraw(); } } });
    const wrap = h('div', { class: 'filters stat-f' });
    filters.redraw = () => wrap.replaceChildren(
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Quick range' }, PRESETS.map(([l, n]) => h('button', { type: 'button', class: st.preset === n ? 'on' : 'g', onclick: () => { st.preset = n; st.from = addDays(today, -n); st.to = today; load(); filters.redraw(); } }, l))),
      h('label', { class: 'inl' }, 'From', date('From', st.from, { max: st.to })), h('label', { class: 'inl' }, 'To', date('To', st.to, { min: st.from, max: today })),
      h('select', { 'aria-label': 'Section', onchange: (e) => { st.section = e.target.value; if (st.section) st.path = ''; load(); filters.redraw(); } }, SECTIONS.map(([v, t]) => h('option', { value: v, selected: v === st.section }, t))),
      h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); st.path = new FormData(e.target).get('path').trim(); if (st.path) st.section = ''; load(); filters.redraw(); } }, h('input', { name: 'path', placeholder: 'Filter path, e.g. /cost-guides/', value: st.path, 'aria-label': 'Filter path' }), h('button', { type: 'submit', class: 'g' }, 'Apply')),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.cmp, onchange: (e) => { st.cmp = e.target.checked; load(); } }), 'Compare with the previous period'));
    filters.redraw(); return wrap;
  };

  async function load() {
    const t = ++ticket; body.replaceChildren(loader('Loading statistics'));
    let d; try { d = await api('GET', `analytics/summary?from=${st.from}&to=${st.to}&compare=${st.cmp ? 1 : 0}&section=${encodeURIComponent(st.section)}&path=${encodeURIComponent(st.path)}`); }
    catch (e) { if (t === ticket) body.replaceChildren(h('p', { class: 'bad-box', role: 'alert' }, e.message)); return; }
    if (t !== ticket) return;
    head.replaceChildren(h('div', {}, h('h1', {}, 'Visitors'), h('p', { class: 'dim' }, 'First-party, aggregate, no cookies and no raw IP addresses. Days follow Asia/Jakarta time.')), h('small', { class: 'dim' }, d.updated_at ? `Last data: ${new Date(d.updated_at).toLocaleString('en-GB')}` : 'No data yet'));
    const m = d.filtered && st.metric !== 'pageviews' ? 'pageviews' : st.metric, empty = d.totals.pageviews === 0;
    const kpi = (k) => { const cur = d.totals[k], dl = st.cmp && d.previousTotals ? delta(cur, d.previousTotals[k]) : null, na = d.filtered && k !== 'pageviews';
      return h('button', { type: 'button', class: 'kpi btn-k' + (m === k ? ' on' : ''), disabled: na, 'aria-pressed': m === k, onclick: () => { st.metric = k; load(); } },
        h('span', {}, METRIC[k] + (k === 'visitors' ? ' (estimate)' : '')), h('b', {}, na ? '\u2013' : fmtNum(cur)), h('small', { class: dl && !na ? (dl.up ? 'up' : 'down') : '' }, na ? 'Not available while filtered' : dl ? `${dl.t} vs previous period` : '\u00a0')); };
    const out = [];
    if (!d.collecting) out.push(h('p', { class: 'note-box', role: 'status' }, 'ANALYTICS_SALT is not set on this Worker, so nothing is being measured. Run `wrangler secret put ANALYTICS_SALT` with at least 32 random characters.'));
    if (d.filtered) out.push(h('p', { class: 'note-box' }, 'Filter active: only pageviews can be counted per page or section; visitors and sessions are not available, and sources, devices and countries stay site-wide.'));
    out.push(h('div', { class: 'kpis' }, kpi('visitors'), kpi('pageviews'), kpi('sessions')));
    if (empty) out.push(h('p', { class: 'empty' }, 'No measured visits in this range yet. The numbers fill in as public pages are visited (bots and visitors with Do Not Track or Global Privacy Control are not counted). No sample numbers are shown.'));
    else {
      out.push(h('section', { class: 'card2' }, h('h2', {}, icon('chart'), `Daily trend \u2014 ${METRIC[m]}`), lineChart(METRIC[m], d.series.map((x) => ({ day: x.day, value: x[m] })), st.cmp && d.previousSeries ? d.previousSeries.map((x) => ({ day: x.day, value: x[m] })) : null), st.cmp && d.previous ? h('small', { class: 'dim' }, `Dashed line: ${d.previous.from} to ${d.previous.to}`) : null));
      out.push(h('div', { class: 'cols' },
        h('section', { class: 'card2' }, h('h2', {}, 'Traffic sources'), bars('sessions', d.sources.map((x) => ({ label: x.source, value: x.sessions, pct: x.pct }))), d.referrers.length ? [h('h3', { class: 'gap' }, 'Top referrers'), list(d.referrers.map((r) => [r.host, r.sessions]))] : null),
        h('section', { class: 'card2' }, h('h2', {}, 'Devices'), bars('visitors', d.devices.map((x) => ({ label: DEVICE[x.device] || x.device, value: x.visitors, pct: x.pct }))), h('h3', { class: 'gap' }, 'Countries'), d.countries ? list(d.countries.map((c) => [country(c.country), c.visitors])) : h('p', { class: 'dim' }, `Shown once there are at least ${d.countriesMin} visitors, so individuals cannot be singled out.`))));
      out.push(h('section', { class: 'card2' }, h('h2', {}, 'Top pages'), h('div', { class: 'tbl-w flat' }, h('table', {}, h('thead', {}, h('tr', {}, ['Page', 'Pageviews', 'Share'].map((x) => h('th', {}, x)))), h('tbody', {}, d.pages.map((p) => h('tr', {}, h('td', {}, h('b', {}, p.title), h('small', { class: 'dim block mono' }, p.path)), h('td', {}, fmtNum(p.pageviews)), h('td', {}, d.totals.pageviews ? `${((p.pageviews / d.totals.pageviews) * 100).toFixed(1)}%` : '\u2013'))))))));
    }
    out.push(h('details', { class: 'defs' }, h('summary', {}, 'Metric definitions'), h('ul', {}, ['visitors', 'sessions', 'pageviews'].map((k) => h('li', {}, h('b', {}, `${METRIC[k]}: `), d.definitions[k]))), h('p', { class: 'dim' }, 'Raw IP addresses and user agents are never stored. A daily hash used only to de-duplicate is deleted after 2 days; aggregates are kept for 400 days.')));
    body.replaceChildren(...out);
  }
  load();
  return [head, filters(), body];
}
