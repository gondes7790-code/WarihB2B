// Articles: list + editor. Same API as before; adds the AI import box, Markdown toolbar/preview, editorial checks and revision loading.
import { h, $, api, say, guard, dirty, nav, f, inp, area, sel, read, counted, status, icon, fmtDate, timeAgo, TODAY, PILLAR_NAME, confirmLeave } from './lib.js';
import { PILLARS, LIMITS, STALE_DAYS, slugify, norm, daysSince, normalizeBody, bodyStats, editorialChecks, planArticleImport } from './fields.js';
import { importBox } from './import-box.js';
import { mediaPicker } from './v-library.js';

const PER = 25;
const NEXT = { draft: [['in_review', 'Send to review']], in_review: [['published', 'Publish'], ['draft', 'Back to draft']], published: [['draft', 'Unpublish']] };

// ---------- list ----------
export async function articleList(_, query) {
  const { items } = await api('GET', 'articles'); const st = { status: query?.get('status') || '', pillar: '', q: '', page: 1 };
  const box = h('div'); const count = (s) => items.filter((a) => !s || a.status === s).length;
  const draw = () => {
    const q = st.q.trim().toLowerCase(); const rows = items.filter((a) => (!st.status || a.status === st.status) && (!st.pillar || a.pillar === st.pillar) && (!q || a.title.toLowerCase().includes(q) || a.slug.includes(q)));
    const pages = Math.max(1, Math.ceil(rows.length / PER)); st.page = Math.min(st.page, pages); const shown = rows.slice((st.page - 1) * PER, st.page * PER);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Status' }, [['', 'All'], ['draft', 'Draft'], ['in_review', 'In review'], ['published', 'Published']].map(([s, t]) => h('button', { type: 'button', class: st.status === s ? 'on' : 'g', onclick: () => { st.status = s; st.page = 1; draw(); } }, `${t} `, h('small', {}, count(s)))));
    const search = inp('q', st.q, 'search', { placeholder: 'Search title or slug\u2026', 'aria-label': 'Search articles' }); search.addEventListener('input', () => { st.q = search.value; st.page = 1; const pos = search.selectionStart; draw(); const n = $('input[name=q]', box); n.focus(); n.setSelectionRange(pos, pos); });
    const pill = sel('pillar', [['', 'All pillars'], ...PILLARS.map((p) => [p.id, p.name])], st.pillar); pill.addEventListener('change', () => { st.pillar = pill.value; st.page = 1; draw(); });
    box.replaceChildren(...[h('div', { class: 'filters' }, seg, search, pill),
      shown.length ? h('div', { class: 'tbl-w' }, h('table', {}, h('thead', {}, h('tr', {}, ['Title', 'Pillar', 'Status', 'Verified', 'Updated', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, shown.map((a) => { const old = a.status === 'published' && a.verified_at && daysSince(a.verified_at) > STALE_DAYS;
          return h('tr', {}, h('td', {}, h('a', { class: 'lnk', href: '#/articles/' + a.id }, a.title), h('small', { class: 'dim block mono' }, `/${a.pillar}/${a.slug}/`)), h('td', {}, PILLAR_NAME[a.pillar] || a.pillar), h('td', {}, status(a.status)),
            h('td', {}, a.verified_at ? fmtDate(a.verified_at) : '\u2014', old ? h('span', { class: 'tag pill warn', title: `Older than ${STALE_DAYS} days` }, 're-check') : null), h('td', {}, timeAgo(a.updated_at)),
            h('td', { class: 'act' }, a.status === 'published' ? h('a', { class: 'g btn-s', href: `/${a.pillar}/${a.slug}/`, target: '_blank', rel: 'noopener' }, 'View') : null, h('a', { class: 'g btn-s', href: '#/articles/' + a.id }, 'Edit'))); })))) :
        h('p', { class: 'empty' }, items.length ? 'No articles match these filters.' : 'No articles yet. Use the Prompt Builder to draft one, or start a new article.'),
      pages > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'g', disabled: st.page <= 1, onclick: () => { st.page--; draw(); } }, 'Previous'), h('span', { class: 'dim' }, `Page ${st.page} of ${pages} \u00b7 ${rows.length} articles`), h('button', { type: 'button', class: 'g', disabled: st.page >= pages, onclick: () => { st.page++; draw(); } }, 'Next')) : null].filter(Boolean));
  };
  draw();
  return [h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, 'Articles'), h('p', { class: 'dim' }, 'Draft, review and publish. Every change keeps a revision.')), h('div', { class: 'row' }, h('a', { class: 'g btn-s', href: '#/prompt' }, icon('spark', 14), ' Prompt Builder'), h('a', { class: 'btn', href: '#/articles/new' }, icon('plus', 14), 'New article'))), box];
}

// ---------- editor ----------
export async function articleEdit(id) {
  const isNew = id === 'new';
  const [cats, inds, auths, tagList, a, revs] = await Promise.all([...['categories', 'industries', 'authors', 'tags'].map((k) => api('GET', k).then((r) => r.items)), isNew ? Promise.resolve({ pillar: 'cost-guides', status: 'draft', verified_at: TODAY, tag_ids: [], author_id: 'editorial-team' }) : api('GET', 'articles/' + id), isNew ? Promise.resolve([]) : api('GET', `articles/${id}/revisions`).then((r) => r.items)]);
  const st = { slugTouched: !isNew, tagIds: new Set(a.tag_ids || []), tab: 'write' }; const tags = [...tagList];
  const title = inp('title', a.title, 'text', { class: 'ttl', placeholder: 'Article title', maxlength: LIMITS.title * 2 }); const slug = inp('slug', a.slug, 'text', { maxlength: LIMITS.slug * 2, autocomplete: 'off' });
  const summary = area('summary', a.summary, 3); const body = area('body_md', a.body_md, 24, { class: 'md', spellcheck: 'true', placeholder: 'Write in Markdown. Use ## for sections; the title is the page H1.' });
  const seoTitle = inp('seo_title', a.seo_title, 'text', { placeholder: 'Defaults to "<title> | WarihKarya"' }); const seoDesc = area('seo_description', a.seo_description, 3);
  const pillar = sel('pillar', PILLARS.map((p) => [p.id, p.name]), a.pillar); const category = sel('category_id', [['', '\u2014 none \u2014'], ...cats.map((x) => [x.id, x.name])], a.category_id); const industry = sel('industry_id', [['', '\u2014 none \u2014'], ...inds.map((x) => [x.id, x.name])], a.industry_id);
  const author = sel('author_id', auths.map((x) => [x.id, x.name]), a.author_id || 'editorial-team'); const verified = inp('verified_at', a.verified_at || '', 'date'); const newTags = inp('new_tags', '', 'text', { placeholder: 'new tags, comma separated' });
  const urlHint = h('small', { class: 'dim mono' }); const stats = h('small', { class: 'dim' }); const checks = h('div', { class: 'checks' }); const serp = h('div', { class: 'snip', 'aria-label': 'Search result preview' }); const chips = h('div', { class: 'chips' });
  const pv = h('div', { class: 'pv prose', hidden: true }); const toolbar = h('div', { class: 'tb', role: 'toolbar', 'aria-label': 'Formatting' });
  const form = h('form', { class: 'ed', 'data-save': '', novalidate: true });
  const tagChips = () => chips.replaceChildren(...(tags.length ? tags.map((t) => h('button', { type: 'button', class: 'chip-t' + (st.tagIds.has(t.id) ? ' on' : ''), 'aria-pressed': st.tagIds.has(t.id), onclick: () => { st.tagIds.has(t.id) ? st.tagIds.delete(t.id) : st.tagIds.add(t.id); dirty.on = true; tagChips(); } }, t.name)) : [h('small', { class: 'dim' }, 'No tags yet. Type new ones below.')]));

  const vals = () => ({ ...read(form) });
  const refresh = () => {
    const v = vals(); const bs = bodyStats(v.body_md);
    urlHint.textContent = `warihkarya.com/${v.pillar}/${v.slug || 'slug'}/`; stats.textContent = `${bs.words} words \u00b7 ${bs.headings} sections \u00b7 ${bs.minutes} min read`;
    const list = editorialChecks({ ...v, verified_at: v.verified_at || null }); const nb = normalizeBody(v.body_md, { title: v.title });
    const gate = list.filter((c) => c.gate); const soft = list.filter((c) => !c.gate && c.level !== 'ok'); const missing = gate.filter((c) => c.level === 'bad').length;
    checks.replaceChildren(...[h('ul', { class: 'cl' }, gate.map((c) => h('li', { class: c.level }, h('span', { class: 'dot' }), c.text))),
      soft.length ? h('ul', { class: 'cl minor' }, soft.map((c) => h('li', { class: 'warn' }, h('span', { class: 'dot' }), c.text))) : h('p', { class: 'dim' }, 'No editorial warnings.'),
      nb.warnings.length ? h('div', { class: 'note-box' }, h('b', {}, 'The site cannot render some of this Markdown'), h('ul', { class: 'note-list' }, nb.warnings.map((w) => h('li', {}, w.text))),
        h('button', { type: 'button', class: 'g', onclick: () => { if (nb.text !== body.value) { body.value = nb.text; body.dispatchEvent(new Event('input', { bubbles: true })); say('Markdown fixed. Review the result in Preview.'); } } }, 'Fix automatically')) : null].filter(Boolean));
    checks.dataset.missing = missing;
    const t = (v.seo_title || `${v.title || 'Article title'} | WarihKarya`).slice(0, 70); serp.replaceChildren(h('small', {}, `warihkarya.com \u203a ${v.pillar} \u203a ${v.slug || 'slug'}`), h('b', {}, t), h('span', {}, (v.seo_description || v.summary || 'The description comes from the summary when left empty.').slice(0, 160)));
  };
  let timer = 0; form.addEventListener('input', (e) => { dirty.on = true; if (e.target === title && !st.slugTouched) slug.value = slugify(title.value); clearTimeout(timer); timer = setTimeout(refresh, 120); });
  slug.addEventListener('input', () => { st.slugTouched = true; slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-/, ''); });
  slug.addEventListener('blur', () => { slug.value = slugify(slug.value); refresh(); });

  // setVals: programmatic form update (AI import, revision load). Dispatches input so counters, checks and the dirty flag follow.
  const setVals = (patch) => { for (const [k, val] of Object.entries(patch)) { const el = form.elements[k]; if (!el) continue; el.value = val ?? ''; el.dispatchEvent(new Event('input', { bubbles: true })); } };
  const applyImport = (p) => {
    const cur = vals(); const plan = planArticleImport(p, { pillars: PILLARS, categories: cats, industries: inds, authors: auths, tags, current: { title: cur.title }, slugTouched: st.slugTouched, today: TODAY });
    const over = ['title', 'summary', 'body_md'].filter((k) => plan.patch[k] !== undefined && String(cur[k]).trim() && String(cur[k]).trim() !== plan.patch[k]);
    if (over.length && !confirm(`These fields already have text and will be replaced: ${over.join(', ')}. Continue?`)) return { cancelled: true };
    if (plan.patch.slug) st.slugTouched = true;
    if (plan.patch.slug && !isNew && a.status === 'published' && plan.patch.slug !== a.slug) plan.warnings.push('This article is published: changing the slug changes its public URL and there is no automatic redirect.');
    setVals(plan.patch);
    if (plan.tags) { st.tagIds = new Set(plan.tags.ids); newTags.value = plan.tags.fresh.join(', '); tagChips(); }
    setTab('write'); dirty.on = true; refresh(); return plan;
  };

  // toolbar
  const wrap = (l, r = l, ph = 'text') => { const s = body.selectionStart; const e = body.selectionEnd; const mid = body.value.slice(s, e) || ph; body.value = body.value.slice(0, s) + l + mid + r + body.value.slice(e); body.dispatchEvent(new Event('input', { bubbles: true })); body.focus(); body.setSelectionRange(s + l.length, s + l.length + mid.length); };
  const lineP = (pre, ph) => { const s = body.selectionStart; const ls = body.value.lastIndexOf('\n', s - 1) + 1; const e = body.selectionEnd; body.value = body.value.slice(0, ls) + pre + (body.value.slice(ls, e) || ph) + body.value.slice(e); body.dispatchEvent(new Event('input', { bubbles: true })); body.focus(); };
  const tb = (label, title, fn) => h('button', { type: 'button', class: 'g', title, 'aria-label': title, onclick: fn }, label);
  toolbar.replaceChildren(tb('H2', 'Section heading', () => lineP('## ', 'Section heading')), tb('H3', 'Sub-heading', () => lineP('### ', 'Sub-heading')), tb(h('b', {}, 'B'), 'Bold', () => wrap('**')), tb('\u2022 List', 'Bullet list', () => lineP('- ', 'item')),
    tb('Link', 'Link', () => wrap('[', '](https://)', 'link text')), tb('Image', 'Insert image from the media library', () => mediaPicker((m) => { const s = body.selectionStart; body.value = `${body.value.slice(0, s)}\n\n![${m.alt || ''}](${m.url})\n\n${body.value.slice(s)}`; body.dispatchEvent(new Event('input', { bubbles: true })); })));
  const writeBtn = h('button', { type: 'button', role: 'tab', class: 'on', onclick: () => setTab('write') }, 'Write'); const prevBtn = h('button', { type: 'button', role: 'tab', onclick: () => setTab('preview') }, 'Preview');
  async function setTab(t) {
    st.tab = t; writeBtn.className = t === 'write' ? 'on' : ''; prevBtn.className = t === 'preview' ? 'on' : ''; writeBtn.setAttribute('aria-selected', t === 'write'); prevBtn.setAttribute('aria-selected', t === 'preview');
    body.hidden = toolbar.hidden = t !== 'write'; pv.hidden = t !== 'preview'; if (t !== 'preview') return;
    pv.textContent = 'Rendering\u2026';
    try { const r = await api('POST', 'markdown', { body_md: body.value }); pv.innerHTML = r.html || '<p>Nothing to preview yet.</p>'; } catch (e) { pv.textContent = ''; say(e.message, true); }
  }

  // save
  const doSave = async (ev) => {
    ev.preventDefault(); const v = vals(); const ids = [...st.tagIds];
    for (const name of v.new_tags.split(',').map((t) => t.trim().slice(0, LIMITS.tag)).filter(Boolean)) {
      const hit = tags.find((t) => norm(t.name) === norm(name) || t.slug === slugify(name)); if (hit) { if (!ids.includes(hit.id)) ids.push(hit.id); continue; }
      const made = await api('POST', 'tags', { name, slug: slugify(name) }); tags.push(made); ids.push(made.id);
    }
    if (ids.length > LIMITS.tags) throw new Error(`An article can have at most ${LIMITS.tags} tags (you selected ${ids.length}).`);
    const payload = { pillar: v.pillar, slug: v.slug || slugify(v.title), title: v.title, summary: v.summary, body_md: v.body_md, seo_title: v.seo_title, seo_description: v.seo_description, verified_at: v.verified_at || null, category_id: v.category_id || null, industry_id: v.industry_id || null, author_id: v.author_id, tag_ids: ids };
    const saved = isNew ? await api('POST', 'articles', payload) : await api('PUT', 'articles/' + id, payload);
    dirty.on = false; say('Saved.'); if (isNew) { history.replaceState(null, '', '#/articles/' + saved.id); nav.current = location.hash; }
    $('#view').replaceChildren(...(await articleEdit(saved.id)));
  };
  form.addEventListener('submit', guard(doSave));

  // workflow / delete / revisions
  const moveTo = (to) => guard(async () => {
    if (dirty.on) throw new Error('Save your changes first, then change the status.');
    if (to === 'published') { const n = (a.body_md.match(/\[VERIFY:[^\]]*\]/g) || []).length; if (n && !confirm(`This article still has ${n} unresolved [VERIFY] marker${n === 1 ? '' : 's'}. Publish anyway?`)) return; }
    await api('POST', `articles/${id}/status`, { status: to }); say(`Status: ${to.replace('_', ' ')}.`); $('#view').replaceChildren(...(await articleEdit(id)));
  });
  const loadRev = (r) => { let s; try { s = JSON.parse(r.snapshot); } catch { say('This revision cannot be read.', true); return; } if (!confirm('Load this revision into the editor? Nothing is saved until you press Save.')) return;
    setVals({ pillar: s.pillar, slug: s.slug, title: s.title, summary: s.summary, body_md: s.body_md, seo_title: s.seo_title, seo_description: s.seo_description, verified_at: s.verified_at, category_id: s.category_id, industry_id: s.industry_id, author_id: s.author_id }); st.tagIds = new Set(s.tag_ids || []); tagChips(); dirty.on = true; say('Revision loaded. Review it, then Save.'); };

  const main = h('div', { class: 'ed-main' }, importBox({ apply: applyImport, open: isNew }),
    f('Title', title), h('label', { class: 'fld' }, h('span', { class: 'lbl' }, 'Slug'), slug, urlHint, a.status === 'published' ? h('small', { class: 'warn-t' }, 'Published: changing the slug changes the public URL (no automatic redirect).') : null),
    counted('Summary (shown as the Executive summary box)', summary, LIMITS.summary),
    h('div', { class: 'tabs2', role: 'tablist' }, writeBtn, prevBtn), toolbar, body, pv, stats,
    h('section', { class: 'card2' }, h('h2', {}, icon('check2'), 'Publish checks'), checks));
  const save = h('section', { class: 'card2' }, h('h2', {}, 'Save'), h('div', { class: 'stack' }, h('button', { type: 'submit' }, 'Save'), h('small', { class: 'dim' }, 'Ctrl/Cmd + S works too. Saving keeps a revision.'), !isNew ? h('a', { class: 'g btn-s', href: '/preview/' + id, target: '_blank', rel: 'noopener' }, icon('eye', 14), ' Preview as public page') : null));
  const flow = isNew ? null : h('section', { class: 'card2' }, h('h2', {}, 'Workflow ', status(a.status)),
    a.published_at ? h('small', { class: 'dim block' }, `Published ${fmtDate(a.published_at)}`) : null,
    h('div', { class: 'stack' }, (NEXT[a.status] || []).map(([to, t], i) => h('button', { type: 'button', class: i ? 'g' : '', onclick: moveTo(to) }, t)),
      h('button', { type: 'button', class: 'g danger', onclick: guard(async () => { if (!confirm('Delete this article? It is hidden and kept in the database, and can be restored there.')) return; await api('DELETE', 'articles/' + id); dirty.on = false; location.hash = '#/articles'; }) }, 'Delete')));
  const group = h('section', { class: 'card2' }, h('h2', {}, 'Classification'), f('Pillar', pillar), f('Category', category), f('Industry', industry), f('Author', author), f('Verified date', verified, 'The date the facts were last checked. Shown as "Updated" on the page.'),
    h('div', { class: 'fld' }, h('span', { class: 'lbl' }, `Tags (max ${LIMITS.tags})`), chips, newTags));
  const seo = h('section', { class: 'card2' }, h('h2', {}, 'SEO'), counted('SEO title', seoTitle, LIMITS.seo_title, '\u2264 60, includes " | WarihKarya"'), counted('SEO description', seoDesc, LIMITS.seo_description, '120\u2013160'), serp);
  const hist = isNew ? null : h('section', { class: 'card2' }, h('h2', {}, 'Revisions'), revs.length ? h('ul', { class: 'plain' }, revs.slice(0, 12).map((r) => h('li', {}, h('span', {}, fmtDate(r.created_at), h('small', { class: 'dim block' }, `${timeAgo(r.created_at)} \u00b7 ${r.actor}`)), h('button', { type: 'button', class: 'g', onclick: () => loadRev(r) }, 'Load')))) : h('p', { class: 'dim' }, 'None yet.'));
  form.replaceChildren(main, h('aside', { class: 'ed-side' }, save, flow, group, seo, hist));
  tagChips(); refresh(); dirty.on = false;
  return [h('div', { class: 'ph-head' }, h('div', {}, h('a', { class: 'lnk', href: '#/articles' }, '\u2190 All articles'), h('h1', {}, isNew ? 'New article' : a.title))), form];
}
