// Vendors (with sourced pricing) and Comparisons (sourced fact table). Same API and rules as before, new layout + AI import.
import { h, $, api, say, guard, dirty, nav, f, inp, area, sel, read, counted, status, icon, fmtDate, timeAgo, TODAY } from './lib.js';
import { LIMITS, STALE_DAYS, slugify, daysSince, planVendorImport, planComparisonImport } from './fields.js';
import { importBox } from './import-box.js';

const rerender = async (fn, id) => $('#view').replaceChildren(...(await fn(id)));
/** Form plumbing shared by both screens: dirty flag, slug autogen from a source field, programmatic setVals. */
function wire(form, srcName, isNew) {
  let touched = !isNew; const src = form.elements[srcName]; const slug = form.elements.slug;
  form.addEventListener('input', (e) => { dirty.on = true; if (e.target === src && !touched) slug.value = slugify(src.value); });
  slug.addEventListener('input', () => { touched = true; slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-/, ''); });
  slug.addEventListener('blur', () => { slug.value = slugify(slug.value); });
  return (patch) => { if (patch.slug) touched = true; for (const [k, v] of Object.entries(patch)) { const el = form.elements[k]; if (!el) continue; el.value = v ?? ''; el.dispatchEvent(new Event('input', { bubbles: true })); } };
}
const head = (title, sub, ...actions) => h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'dim' }, sub) : null), h('div', { class: 'row' }, actions));
const back = (href, text) => h('a', { class: 'lnk', href }, '\u2190 ' + text);
const planApply = (plan, set, form, cur) => (p) => { const r = plan(p); const over = Object.keys(r.patch).filter((k) => k !== 'slug' && String(cur(k)).trim() && String(cur(k)).trim() !== r.patch[k]); if (over.length && !confirm(`These fields already have text and will be replaced: ${over.join(', ')}. Continue?`)) return { cancelled: true }; set(r.patch); return r; };

// ---------- vendors ----------
export async function vendorList() {
  const { items } = await api('GET', 'vendors');
  return [head('Vendors', 'Facts about products. No ratings or scores, and every price carries a source and a date.', h('a', { class: 'btn', href: '#/vendors/new' }, icon('plus', 14), 'New vendor')),
    items.length ? h('div', { class: 'tbl-w' }, h('table', {}, h('thead', {}, h('tr', {}, ['Vendor', 'Status', 'Website', 'Updated'].map((t) => h('th', {}, t)))),
      h('tbody', {}, items.map((v) => h('tr', {}, h('td', {}, h('a', { class: 'lnk', href: '#/vendors/' + v.id }, v.name)), h('td', {}, status(v.status)), h('td', { class: 'mono' }, v.website_url || '\u2014'), h('td', {}, timeAgo(v.updated_at))))))) : h('p', { class: 'empty' }, 'No vendors yet. Add one, then record its prices with sources.')];
}
export async function vendorEdit(id) {
  const isNew = id === 'new'; const v = isNew ? { pricing: [] } : await api('GET', 'vendors/' + id);
  const form = h('form', { class: 'card2', 'data-save': '', novalidate: true },
    h('div', { class: 'row2' }, f('Name', inp('name', v.name, 'text', { maxlength: 240 })), f('Slug', inp('slug', v.slug)), f('Website (https://\u2026)', inp('website_url', v.website_url))),
    counted('Summary (facts only, no ratings)', area('summary', v.summary, 4), LIMITS.vendor_summary), h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Save')));
  const set = wire(form, 'name', isNew);
  form.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); const body = read(form); const s = isNew ? await api('POST', 'vendors', body) : await api('PUT', 'vendors/' + id, body); dirty.on = false; say('Saved.'); if (isNew) { history.replaceState(null, '', '#/vendors/' + s.id); nav.current = location.hash; } await rerender(vendorEdit, s.id); }));
  const parts = [head(isNew ? 'New vendor' : v.name, null), back('#/vendors', 'All vendors'), importBox({ apply: planApply(planVendorImport, set, form, (k) => form.elements[k]?.value ?? ''), open: isNew }), form];
  if (!isNew) {
    const to = v.status === 'published' ? 'draft' : 'published';
    parts.push(h('section', { class: 'card2' }, h('h2', {}, 'Status ', status(v.status)), h('p', { class: 'dim' }, 'Publishing needs a summary and a website.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: guard(async () => { if (dirty.on) throw new Error('Save your changes first.'); await api('POST', `vendors/${id}/status`, { status: to }); await rerender(vendorEdit, id); }) }, to === 'published' ? 'Publish' : 'Unpublish'),
        h('a', { class: 'g btn-s', href: '/vendors/' + v.slug + '/', target: '_blank', rel: 'noopener' }, 'Public page'),
        h('button', { type: 'button', class: 'g danger', onclick: guard(async () => { if (!confirm('Delete this vendor?')) return; await api('DELETE', 'vendors/' + id); dirty.on = false; location.hash = '#/vendors'; }) }, 'Delete vendor'))));
    const pf = h('form', { class: 'card2', novalidate: true }, h('h2', {}, 'Add price'), h('div', { class: 'row2' }, f('Plan', inp('plan_name')), f('Amount (blank = contact vendor)', inp('price_amount')), f('Currency', inp('currency', 'USD')),
      f('Billing', sel('billing_period', [['month', 'month'], ['year', 'year'], ['one_time', 'one time'], ['custom', 'custom']], 'month')), f('Unit (per user)', inp('unit')), f('Source URL', inp('source_url')), f('Checked on', inp('verified_at', TODAY, 'date'))), f('Notes', inp('notes')),
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Add price')));
    pf.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); const x = read(pf); await api('POST', `vendors/${id}/pricing`, { ...x, price_amount: x.price_amount === '' ? null : x.price_amount }); await rerender(vendorEdit, id); }));
    parts.push(h('section', { class: 'card2' }, h('h2', {}, 'Pricing', h('small', { class: 'dim' }, ' every row needs a source and a check date')), v.pricing.length ? h('div', { class: 'tbl-w flat' }, h('table', {}, h('thead', {}, h('tr', {}, ['Plan', 'Price', 'Billing', 'Checked', 'Source', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, v.pricing.map((p) => h('tr', {}, h('td', {}, p.plan_name), h('td', {}, p.price_amount === null ? 'Contact vendor' : `${p.currency} ${p.price_amount}${p.unit ? ' ' + p.unit : ''}`), h('td', {}, p.billing_period), h('td', {}, p.verified_at, daysSince(p.verified_at) > STALE_DAYS ? h('span', { class: 'tag pill warn' }, 're-check') : null), h('td', { class: 'mono wrapt' }, p.source_url),
        h('td', {}, h('button', { type: 'button', class: 'g danger', onclick: guard(async () => { await api('DELETE', `vendors/${id}/pricing/${p.id}`); await rerender(vendorEdit, id); }) }, 'Delete'))))))) : h('p', { class: 'empty' }, 'No prices recorded. Without a sourced price the vendor page says "contact vendor".')), pf);
  }
  return parts;
}

// ---------- comparisons ----------
export async function comparisonList() {
  const { items } = await api('GET', 'comparisons');
  return [head('Comparisons', 'Side-by-side sourced facts. Never scores, never a winner.', h('a', { class: 'btn', href: '#/comparisons/new' }, icon('plus', 14), 'New comparison')),
    items.length ? h('div', { class: 'tbl-w' }, h('table', {}, h('thead', {}, h('tr', {}, ['Comparison', 'Status', 'Updated'].map((t) => h('th', {}, t)))), h('tbody', {}, items.map((c) => h('tr', {}, h('td', {}, h('a', { class: 'lnk', href: '#/comparisons/' + c.id }, c.title)), h('td', {}, status(c.status)), h('td', {}, timeAgo(c.updated_at))))))) : h('p', { class: 'empty' }, 'No comparisons yet. Publish at least two vendors first.')];
}
export async function comparisonEdit(id) {
  const isNew = id === 'new'; const c = isNew ? {} : await api('GET', 'comparisons/' + id);
  const form = h('form', { class: 'card2', 'data-save': '', novalidate: true }, h('div', { class: 'row2' }, f('Title', inp('title', c.title)), f('Slug', inp('slug', c.slug))),
    counted('Summary', area('summary', c.summary, 3), LIMITS.comparison_summary), counted('Methodology (what was checked, when, and what was not)', area('methodology', c.methodology, 6), LIMITS.methodology), h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Save')));
  const set = wire(form, 'title', isNew);
  form.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); const s = isNew ? await api('POST', 'comparisons', read(form)) : await api('PUT', 'comparisons/' + id, read(form)); dirty.on = false; say('Saved.'); if (isNew) { history.replaceState(null, '', '#/comparisons/' + s.id); nav.current = location.hash; } await rerender(comparisonEdit, s.id); }));
  const parts = [head(isNew ? 'New comparison' : c.title, null), back('#/comparisons', 'All comparisons'), importBox({ apply: planApply(planComparisonImport, set, form, (k) => form.elements[k]?.value ?? ''), open: isNew,
    hint: 'The AI also suggests criteria in its editor notes; add them below.' }), form];
  if (!isNew) {
    const reload = () => rerender(comparisonEdit, id); const locked = c.status === 'published'; const to = locked ? 'draft' : 'published';
    parts.push(h('section', { class: 'card2' }, h('h2', {}, 'Status ', status(c.status)), h('p', { class: 'dim' }, 'Publishing needs a summary, a methodology, 2+ published vendors, 1+ criterion and a sourced fact in every cell.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: guard(async () => { if (dirty.on) throw new Error('Save your changes first.'); await api('POST', `comparisons/${id}/status`, { status: to }); await reload(); }) }, locked ? 'Unpublish (needed to change structure)' : 'Publish'),
        h('a', { class: 'g btn-s', href: '/compare/' + c.slug + '/', target: '_blank', rel: 'noopener' }, 'Public page'), h('button', { type: 'button', class: 'g danger', onclick: guard(async () => { if (!confirm('Delete this comparison?')) return; await api('DELETE', 'comparisons/' + id); dirty.on = false; location.hash = '#/comparisons'; }) }, 'Delete comparison'))));
    const vendors = (await api('GET', 'vendors')).items.filter((v) => v.status === 'published');
    const af = h('form', { novalidate: true }, h('div', { class: 'row2' }, f('Add criterion', inp('label')), h('div', { class: 'fld' }, h('span', { class: 'lbl' }, '\u00a0'), h('button', { type: 'submit', disabled: locked }, 'Add criterion'))));
    af.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); await api('POST', `comparisons/${id}/criteria`, read(af)); await reload(); }));
    const vf = h('form', { novalidate: true }, h('div', { class: 'row2' }, f('Add product (published vendors)', sel('vendor_id', vendors.map((v) => [v.id, v.name]))), h('div', { class: 'fld' }, h('span', { class: 'lbl' }, '\u00a0'), h('button', { type: 'submit', disabled: locked || !vendors.length }, 'Add product'))));
    vf.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); await api('POST', `comparisons/${id}/items`, read(vf)); await reload(); }));
    const byKey = Object.fromEntries(c.cells.map((k) => [k.item_id + ':' + k.criterion_id, k]));
    const chip = (text, path) => h('span', { class: 'tag chipx' }, text, h('button', { type: 'button', class: 'x', disabled: locked, 'aria-label': 'Remove ' + text, onclick: guard(async () => { await api('DELETE', path); await reload(); }) }, '\u00d7'));
    const cellHost = h('div', { id: 'cellform' });
    const cellForm = (item, crit, x) => { const cf = h('form', { class: 'card2 inner', novalidate: true }, h('h3', {}, `${item.vendor_name} \u2014 ${crit.label}`), f('Value (a fact, not a rating)', inp('value', x?.value)), f('Source URL', inp('source_url', x?.source_url)), f('Checked on', inp('verified_at', x?.verified_at || TODAY, 'date')), h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Save fact')));
      cf.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); await api('PUT', `comparisons/${id}/cells`, { ...read(cf), item_id: item.id, criterion_id: crit.id }); await reload(); })); cellHost.replaceChildren(cf); cf.scrollIntoView({ block: 'center' }); };
    parts.push(h('section', { class: 'card2' }, h('h2', {}, 'Table'), af, vf,
      h('p', {}, h('b', {}, 'Criteria: '), c.criteria.length ? c.criteria.map((k) => chip(k.label, `comparisons/${id}/criteria/${k.id}`)) : h('span', { class: 'dim' }, 'none yet')),
      h('p', {}, h('b', {}, 'Products: '), c.items.length ? c.items.map((i) => chip(i.vendor_name, `comparisons/${id}/items/${i.id}`)) : h('span', { class: 'dim' }, 'none yet')),
      c.items.length && c.criteria.length ? h('div', { class: 'tbl-w flat' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Criterion'), c.items.map((i) => h('th', {}, i.vendor_name)))),
        h('tbody', {}, c.criteria.map((k) => h('tr', {}, h('th', {}, k.label), c.items.map((i) => { const x = byKey[i.id + ':' + k.id]; return h('td', {}, x ? [x.value, h('br'), h('small', { class: 'dim' }, x.verified_at)] : h('small', { class: 'dim' }, 'missing'), h('br'), h('button', { type: 'button', class: 'g', onclick: () => cellForm(i, k, x) }, x ? 'Edit' : 'Set')); })))))) : null, cellHost));
  }
  return parts;
}
