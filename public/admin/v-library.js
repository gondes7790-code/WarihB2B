// Taxonomy (categories, industries, tags, authors) and the Media library, plus the image picker used by the article editor.
import { h, api, say, guard, f, inp, area, sel, read, counted, icon, modal, copyText, compressImage, fmtBytes, fmtDate, $ } from './lib.js';
import { LIMITS, slugify, planTaxonomyImport } from './fields.js';
import { importBox } from './import-box.js';

const KINDS = [
  { k: 'categories', title: 'Categories', one: 'category', desc: true, hint: 'Software or cost areas, e.g. Accounting, CRM.' },
  { k: 'industries', title: 'Industries', one: 'industry', desc: true, hint: 'Sectors the content speaks to.' },
  { k: 'tags', title: 'Tags', one: 'tag', desc: true, hint: 'Free-form topics; also created from the article editor.' },
  { k: 'authors', title: 'Authors', one: 'author', desc: false, hint: 'Shown as the byline. The default author cannot be deleted.' },
];
export async function taxonomy() {
  const data = {}; await Promise.all(KINDS.map(async (c) => { data[c.k] = (await api('GET', c.k)).items; }));
  const reload = async () => $('#view').replaceChildren(...(await taxonomy()));
  const edit = (c, x) => {
    const form = h('form', { novalidate: true }, c.k !== 'authors' ? importBox({ apply: (p) => { const r = planTaxonomyImport(p); for (const [n, v] of Object.entries(r.patch)) form.elements[n].value = v; return r; }, hint: 'Fills Name, Slug and Description.' }) : null,
      f('Name', inp('name', x.name)), c.k !== 'authors' ? f('Slug (changing it changes URLs)', inp('slug', x.slug)) : null, c.k === 'authors' ? counted('Bio', area('bio', x.bio, 4), 1000) : counted('Description', area('description', x.description, 3), LIMITS.description),
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Save changes')));
    const m = modal(`Edit ${c.one}`, form);
    form.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); const b = read(form); if (b.slug !== undefined) b.slug = slugify(b.slug); await api('PUT', `${c.k}/${x.id}`, b); m.close(); say('Saved.'); await reload(); }));
  };
  const sections = KINDS.map((c) => {
    const add = h('form', { class: 'addrow', novalidate: true }, f('Name', inp('name')), c.k !== 'authors' ? f('Slug', inp('slug')) : null, h('button', { type: 'submit' }, `Add ${c.one}`));
    if (c.k !== 'authors') { const n = add.elements.name; const s = add.elements.slug; let t = false; s.addEventListener('input', () => { t = true; }); n.addEventListener('input', () => { if (!t) s.value = slugify(n.value); }); }
    add.addEventListener('submit', guard(async (ev) => { ev.preventDefault(); const b = read(add); if (b.slug !== undefined) b.slug = slugify(b.slug); await api('POST', c.k, b); await reload(); }));
    const rows = data[c.k];
    return h('section', { class: 'card2' }, h('h2', {}, c.title), h('p', { class: 'dim' }, c.hint), rows.length ? h('div', { class: 'tbl-w flat' }, h('table', {}, h('tbody', {}, rows.map((x) => h('tr', {}, h('td', {}, x.name), h('td', { class: 'mono' }, x.slug || ''), h('td', { class: 'dim' }, (x.description ?? x.bio ?? '').slice(0, 90)),
      h('td', { class: 'act' }, h('button', { type: 'button', class: 'g btn-s', onclick: () => edit(c, x) }, 'Edit'), h('button', { type: 'button', class: 'g btn-s danger', onclick: guard(async () => { if (!confirm(`Delete "${x.name}"?`)) return; await api('DELETE', `${c.k}/${x.id}`); await reload(); }) }, 'Delete'))))))) : h('p', { class: 'empty' }, 'Nothing here yet.'), add);
  });
  return [h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, 'Taxonomy'), h('p', { class: 'dim' }, 'The labels that organise articles. Names and descriptions can be drafted with the Prompt Builder.'))), h('div', { class: 'grid2' }, sections)];
}

// ---------- media ----------
export async function media() {
  const { items } = await api('GET', 'media'); const reload = async () => $('#view').replaceChildren(...(await media()));
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': 'Image file' }); const alt = inp('alt', '', 'text', { maxlength: 200, placeholder: 'Describe the image for readers who cannot see it' });
  const info = h('small', { class: 'dim' }, 'PNG, JPEG or WebP, max 5 MB. Large photos are converted to WebP (max 1920 px) in your browser first, which also removes location data.');
  const up = h('form', { class: 'card2 up', novalidate: true }, h('h2', {}, icon('upload'), 'Upload'), h('div', { class: 'row2' }, f('Image', file), f('Alt text', alt)), info, h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Upload')));
  const drop = up; ['dragover', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'drop' && e.dataTransfer?.files?.[0]) { const dt = new DataTransfer(); dt.items.add(e.dataTransfer.files[0]); file.files = dt.files; } }));
  up.addEventListener('submit', guard(async (ev) => {
    ev.preventDefault(); const src = file.files[0]; if (!src) throw new Error('Choose an image first.'); const out = await compressImage(src);
    const r = await api('POST', `media?alt=${encodeURIComponent(alt.value)}&filename=${encodeURIComponent(out.name)}`, out, { 'Content-Type': out.type });
    await reload(); say(''); $('#msg').replaceChildren(h('p', { class: 'ok' }, h('span', {}, `Uploaded (${fmtBytes(out.size)}). Markdown: `, h('code', {}, r.markdown)), h('button', { type: 'button', class: 'g btn-s', onclick: () => copyText(r.markdown).then(() => say('Copied.')) }, 'Copy')));
  }));
  const open = (m) => {
    const a = inp('alt', m.alt, 'text', { maxlength: 200 }); const md = `![${(m.alt || '').replace(/[[\]]/g, '')}](${m.url})`;
    const box = h('div', { class: 'md-detail' }, h('img', { src: m.url, alt: m.alt || '' }), h('div', {}, f('Alt text', a), h('small', { class: 'dim block' }, `${m.filename} \u00b7 ${fmtBytes(m.size)} \u00b7 ${fmtDate(m.created_at)}`),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: guard(async () => { await api('PUT', 'media/' + m.id, { alt: a.value }); mm.close(); say('Saved.'); await reload(); }) }, 'Save alt text'), h('button', { type: 'button', class: 'g', onclick: () => copyText(md).then(() => say('Markdown copied.')) }, 'Copy Markdown'),
        h('button', { type: 'button', class: 'g danger', onclick: guard(async () => { if (!confirm('Delete this image? It cannot be deleted while an article uses it.')) return; await api('DELETE', 'media/' + m.id); mm.close(); await reload(); }) }, 'Delete'))));
    const mm = modal('Image', box, { wide: true });
  };
  return [h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, 'Media'), h('p', { class: 'dim' }, 'Images for articles. Insert them from the editor toolbar or copy the Markdown.'))), up,
    items.length ? h('div', { class: 'mgrid' }, items.map((m) => h('button', { type: 'button', class: 'mt', onclick: () => open(m), 'aria-label': m.alt || m.filename }, h('img', { src: m.url, alt: '', loading: 'lazy' }), h('small', {}, m.alt || m.filename)))) : h('p', { class: 'empty' }, 'No images yet.')];
}
export async function mediaPicker(onPick) {
  const body = h('div', {}, h('p', { class: 'dim' }, 'Loading\u2026')); const m = modal('Insert image', body, { wide: true });
  try { const { items } = await api('GET', 'media'); body.replaceChildren(items.length ? h('div', { class: 'mgrid' }, items.map((x) => h('button', { type: 'button', class: 'mt', onclick: () => { onPick(x); m.close(); } }, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('small', {}, x.alt || x.filename)))) : h('p', { class: 'empty' }, 'No images yet. Upload one in Media first.')); } catch (e) { body.textContent = e.message; }
}
