// WarihKarya admin. Vanilla JS, no inner-HTML from data: every value is inserted as text, so stored content cannot inject markup.
// Security does not depend on this file: every /api/admin/* call is re-checked in the Worker (Access JWT, ADMIN_EMAIL, Origin).
const app = document.getElementById('app'); const msgBox = document.getElementById('msg');
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v === false || v == null) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const say = (text, bad = false) => { msgBox.replaceChildren(text ? h('p', { class: bad ? 'bad' : '' }, text) : ''); };
async function api(method, path, body, headers = {}) {
  const opt = { method, credentials: 'same-origin', headers: { ...headers } };
  if (body !== undefined && !(body instanceof ArrayBuffer)) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); } else if (body) opt.body = body;
  const r = await fetch('/api/admin/' + path, opt); const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data.details && data.details.join('; ')) || data.detail || data.error || `HTTP ${r.status}`);
  return data;
}
const guard = (fn) => async (...a) => { try { say(''); await fn(...a); } catch (e) { say(e.message, true); } };
const f = (label, el) => h('div', {}, h('label', {}, label), el);
const inp = (name, value = '', type = 'text') => h('input', { name, type, value: value ?? '' });
const area = (name, value = '') => { const t = h('textarea', { name }); t.value = value ?? ''; return t; };
const sel = (name, opts, cur) => { const s = h('select', { name }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = cur ?? ''; return s; };
const read = (form) => Object.fromEntries([...form.elements].filter((e) => e.name).map((e) => [e.name, e.value]));
const tag = (s) => h('span', { class: 'tag ' + s }, s.replace('_', ' '));
const go = (hash) => { location.hash = hash; };
const TODAY = new Date().toISOString().slice(0, 10);
const PILLARS = [['software-reviews', 'Software Reviews'], ['cost-guides', 'Cost Guides'], ['templates-tools', 'Templates & Tools'], ['industries', 'Industries']];


// ---------- Editorial Markdown tools ----------
function inlineMarkdown(text, parent) {
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    parent.append(document.createTextNode(text.slice(at, m.index)));
    const token = m[0]; let node;
    if (token.startsWith('**')) { node = h('strong', {}, token.slice(2, -2)); }
    else if (token.startsWith('*')) node = h('em', {}, token.slice(1, -1));
    else if (token.startsWith('`')) node = h('code', {}, token.slice(1, -1));
    else { const q = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token); node = h('a', { href: q[2], target: '_blank', rel: 'noopener noreferrer' }, q[1]); }
    parent.append(node); at = re.lastIndex;
  }
  parent.append(document.createTextNode(text.slice(at)));
}
function renderMarkdownPreview(source, target) {
  target.replaceChildren();
  const lines = (source || '').replace(/\r/g, '').split('\n'); let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^```/.test(line)) {
      i++; const code = []; while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]); i++;
      target.append(h('pre', {}, h('code', {}, code.join('\n')))); continue;
    }
    if (/^---+$/.test(line.trim())) { target.append(h('hr')); i++; continue; }
    const hm = /^(#{1,3})\s+(.+)$/.exec(line);
    if (hm) { const level = hm[1].length === 1 ? 2 : hm[1].length; const el = h('h' + level); inlineMarkdown(hm[2], el); target.append(el); i++; continue; }
    if (/^>\s?/.test(line)) { const q = h('blockquote'); inlineMarkdown(line.replace(/^>\s?/, ''), q); target.append(q); i++; continue; }
    if (/^\|.*\|$/.test(line) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i+1])) {
      const rows = [line]; i += 2; while (i < lines.length && /^\|.*\|$/.test(lines[i])) rows.push(lines[i++]);
      const cell = (s) => s.replace(/^\||\|$/g, '').split('|').map(x => x.trim());
      const table = h('table'), thead = h('thead'), tr = h('tr');
      cell(rows[0]).forEach(x => { const th = h('th'); inlineMarkdown(x, th); tr.append(th); }); thead.append(tr); table.append(thead);
      const tbody = h('tbody'); rows.slice(1).forEach(row => { const tr = h('tr'); cell(row).forEach(x => { const td = h('td'); inlineMarkdown(x, td); tr.append(td); }); tbody.append(tr); }); table.append(tbody); target.append(table); continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d/.test(line), list = h(ordered ? 'ol' : 'ul');
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/.test(lines[i]) : /^\s*[-*]\s+/.test(lines[i]))) {
        const li = h('li'); inlineMarkdown(lines[i++].replace(/^\s*(?:[-*]|\d+[.)])\s+/, ''), li); list.append(li);
      } target.append(list); continue;
    }
    const para = h('p'); const bits = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>|```|---+$|\s*[-*]\s+|\s*\d+[.)]\s+|\|.*\|$)/.test(lines[i])) bits.push(lines[i++].trim());
    inlineMarkdown(bits.join(' '), para); target.append(para);
  }
}
const PROMPT_FIELDS = ['Title','Pillar','Slug','Summary','Body','SEO title','SEO description','Methodology & sources','Tags'];
function parseEditorialReply(raw) {
  const lines = raw.replace(/\r/g,'').split('\n'), out = {}; let key = '';
  const aliases = {'title':'title','judul':'title','pillar':'pillar','content pillar':'pillar','slug':'slug','summary':'summary','excerpt':'summary','body':'body_md','body markdown':'body_md','content':'body_md','seo title':'seo_title','seo description':'seo_description','methodology & sources':'methodology','sources':'methodology','tags':'tags'};
  for (const line of lines) {
    const m = /^@@\s*(.+?)\s*:?\s*$/.exec(line);
    if (m) { key = aliases[m[1].toLowerCase().trim()] || ''; if (key && !(key in out)) out[key] = []; continue; }
    if (key) out[key].push(line);
  }
  Object.keys(out).forEach(k => out[k] = out[k].join('\n').trim());
  return out;
}
function promptStudio() {
  const title = inp('title'), pillar = sel('pillar', PILLARS, 'cost-guides');
  const audience = sel('audience', [['procurement leaders','Procurement leaders'],['business owners','Business owners'],['finance teams','Finance teams'],['IT decision-makers','IT decision-makers'],['operations leaders','Operations leaders'],['general B2B readers','General B2B readers']], 'procurement leaders');
  const format = sel('format', [['guide','Practical cost / procurement guide'],['review','Software review'],['comparison','Vendor or solution comparison'],['template','Template / operational resource'],['industry','Industry explainer'],['howto','How-to / implementation guide']], 'guide');
  const objective = area('objective'); objective.rows = 3;
  const evidence = area('evidence'); evidence.rows = 5;
  const constraints = area('constraints'); constraints.rows = 3;
  const research = h('input', { type:'checkbox', checked:true });
  const result = area('prompt'); result.rows = 18; result.readOnly = true;
  const build = () => {
    const titleText = title.value.trim() || '[Insert working title]';
    const p = `You are a senior B2B editorial researcher and writer for WarihKarya, an English-language authority and resource portal for business software, procurement, costs, operational tools, and industry decision-making.

EDITORIAL ASSIGNMENT
Working title: ${titleText}
Content pillar: ${pillar.value}
Content format: ${format.value}
Primary audience: ${audience.value}
Reader outcome: ${objective.value.trim() || 'Help the reader make a clearer, evidence-led business decision.'}
Research mode: ${research.checked ? 'Research current, primary and authoritative sources. Cite every material factual claim with source name, URL and access/verification date.' : 'Use only the supplied evidence. Do not add unsupported facts.'}

WARIHKARYA EDITORIAL STANDARD
- Write in clear, precise, natural professional English. Be useful to decision-makers; avoid sales language, generic openings and empty claims.
- Start with the real business problem, decision, cost pressure or operational context. Never open with “This is…” or “In today’s…”.
- Explain assumptions, scope, trade-offs, limitations and who the guidance applies to.
- Separate verified facts, vendor claims, estimates and editorial analysis.
- Never invent prices, features, integrations, ROI, performance, compliance status, customer counts, benchmarks or quotes.
- For pricing and product details, state region, plan, currency and verification date where available. If not verified, mark [VERIFY: detail].
- Do not imply WarihKarya tested a product or interviewed a source unless the supplied evidence says so.
- Use specific examples only when supported; do not fabricate case studies.
- Use comparison tables only when criteria are comparable and evidence exists. Do not create ratings or rankings without a disclosed method.
- Include practical next steps and decision criteria relevant to ${audience.value}.

SOURCE MATERIAL / FACTS
${evidence.value.trim() || '[No source material supplied. Identify evidence gaps; do not fabricate facts.]'}

ADDITIONAL EDITORIAL CONSTRAINTS
${constraints.value.trim() || 'No additional constraints.'}

OUTPUT CONTRACT
Return one complete response using these exact field markers, with no introduction or commentary outside them:
@@ Title
[Concise, descriptive title]
@@ Pillar
[One of: software-reviews, cost-guides, templates-tools, industries]
@@ Slug
[lowercase-hyphenated URL slug]
@@ Summary
[Useful 1–2 sentence summary]
@@ Body
[Full article in the WarihKarya Markdown subset: ## and ### headings, paragraphs, **bold**, *italic*, bullets, numbered steps, blockquotes, simple pipe tables and horizontal rules. Do not use HTML or H1. Structure must fit the topic, not a generic template.]
@@ SEO title
[Search title, ideally concise]
@@ SEO description
[Accurate meta description]
@@ Methodology & sources
[Research method, scope, limitations and source URLs; if no research, state that]
@@ Tags
[Comma-separated relevant tags]

Do not output empty filler. Use [VERIFY: …] where a material fact cannot be established.`;
    result.value = p;
  };
  const copy = h('button', { type:'button', onclick: () => { result.select(); document.execCommand('copy'); say('Prompt copied.'); } }, 'Copy prompt');
  const buildBtn = h('button', { type:'button', onclick: build }, 'Generate prompt');
  const card = h('section', { class:'card prompt-card' },
    h('div', { class:'eyebrow' }, 'EDITORIAL WORKSPACE / AI BRIEF'),
    h('h1', {}, 'Prompt Studio'),
    h('p', { class:'muted' }, 'Build a WarihKarya-specific brief. The output format matches the editor’s automatic field importer.'),
    h('div', { class:'row' }, f('Working title', title), f('Content pillar', pillar), f('Content format', format), f('Primary audience', audience)),
    f('Reader outcome', objective), f('Source material, verified facts and URLs', evidence), f('Additional constraints', constraints),
    h('label', { class:'checkline' }, research, ' Allow current-source research (AI must cite sources it actually checks)'),
    h('div', { class:'actions' }, buildBtn, copy),
    f('Generated prompt', result),
    h('p', { class:'hint' }, 'Workflow: generate → copy into your AI tool → copy its full response → paste into the article editor’s AI import box. Nothing is published automatically.'));
  build();
  app.replaceChildren(card);
}
function importPanel(form, fields) {
  const box = area('ai_reply'); box.rows = 5; box.placeholder = 'Paste the complete AI response containing @@ field markers. Pasting will parse it automatically.';
  const status = h('p', { class:'muted' }, 'Fields not included in the response remain unchanged. Review all imported content before saving.');
  const apply = () => {
    const parsed = parseEditorialReply(box.value);
    const mapped = {title:'title',pillar:'pillar',slug:'slug',summary:'summary',body_md:'body_md',seo_title:'seo_title',seo_description:'seo_description'};
    let count = 0;
    Object.entries(mapped).forEach(([k,name]) => { if (parsed[k] && fields[name]) { fields[name].value = parsed[k]; fields[name].dispatchEvent(new Event('input',{bubbles:true})); count++; } });
    status.textContent = count ? `${count} fields imported. Review the values and Markdown preview, then save manually.` : 'No recognised @@ markers found. Use the Prompt Studio output format.';
    status.className = count ? 'success-text' : 'error-text';
  };
  box.addEventListener('paste', ev => { const text = ev.clipboardData?.getData('text') || ''; if (/^\s*@@/m.test(text)) { ev.preventDefault(); box.value = text; apply(); } });
  return h('section', {class:'card import-card'}, h('h2',{},'AI response importer'), h('p',{class:'muted'},'Paste a structured WarihKarya response. The parser fills matching fields without saving or publishing.'), box, h('div',{class:'actions'}, h('button',{type:'button',onclick:apply},'Parse and fill fields'), h('button',{type:'button',class:'ghost',onclick:()=>{box.value='';status.textContent='Importer cleared.'}},'Clear')), status);
}

// ---------- Articles ----------
async function articleList() {
  const status = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || '';
  const { items } = await api('GET', 'articles' + (status ? `?status=${encodeURIComponent(status)}` : ''));
  app.replaceChildren(h('h1', {}, 'Articles'),
    h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/articles/new' }, 'New article'), ...['', 'draft', 'in_review', 'published'].map((s) => h('a', { class: 'btn ghost', href: '#/articles' + (s ? `?status=${s}` : '') }, s ? s.replace('_', ' ') : 'all'))),
    h('table', {}, h('thead', {}, h('tr', {}, ['Title', 'Pillar', 'Status', 'Updated'].map((t) => h('th', {}, t)))),
      h('tbody', {}, items.map((a) => h('tr', {}, h('td', {}, h('a', { href: '#/articles/' + a.id }, a.title)), h('td', {}, a.pillar), h('td', {}, tag(a.status)), h('td', {}, a.updated_at.slice(0, 10)))))));
}
async function articleEdit(id) {
  const isNew = id === 'new'; const a = isNew ? { pillar: 'cost-guides', status: 'draft', verified_at: TODAY, tag_ids: [] } : await api('GET', 'articles/' + id);
  const [cats, inds, auths, tags] = await Promise.all(['categories', 'industries', 'authors', 'tags'].map((k) => api('GET', k).then((r) => r.items)));
  const form = h('form', { onsubmit: guard(async (ev) => {
    ev.preventDefault(); const v = read(form); const body = { ...v, category_id: v.category_id || null, industry_id: v.industry_id || null, verified_at: v.verified_at || null, tag_ids: [...form.querySelectorAll('input[name=tag]:checked')].map((c) => c.value) };
    delete body.tag; const saved = isNew ? await api('POST', 'articles', body) : await api('PUT', 'articles/' + id, body);
    say('Saved.'); if (isNew) go('#/articles/' + saved.id); else articleEdit(id);
  }) },
  h('div', { class: 'row' }, f('Pillar', sel('pillar', PILLARS, a.pillar)), f('Slug', inp('slug', a.slug)), f('Verified date (YYYY-MM-DD)', inp('verified_at', a.verified_at))),
  f('Title', inp('title', a.title)), f('Summary', area('summary', a.summary)),
  (() => {
    const bodyField = area('body_md', a.body_md); bodyField.className = 'markdown-source'; bodyField.rows = 22;
    const preview = h('article', {class:'markdown-preview'}); preview.hidden = true;
    const sourceTab = h('button',{type:'button',class:'ghost active',onclick:()=>{bodyField.hidden=false;preview.hidden=true;sourceTab.classList.add('active');previewTab.classList.remove('active');}},'Markdown');
    const previewTab = h('button',{type:'button',class:'ghost',onclick:()=>{renderMarkdownPreview(bodyField.value,preview);bodyField.hidden=true;preview.hidden=false;previewTab.classList.add('active');sourceTab.classList.remove('active');}},'Preview');
    bodyField.addEventListener('input',()=>{if(!preview.hidden)renderMarkdownPreview(bodyField.value,preview);});
    return h('section',{class:'editor-card'},h('div',{class:'editor-heading'},h('div',{},h('h2',{},'Article body'),h('p',{class:'muted'},'Write in Markdown. Preview is rendered locally and safely.')),h('div',{class:'tab-actions'},sourceTab,previewTab)),bodyField,preview,h('p',{class:'hint'},'Supported: ## / ### headings, paragraphs, bold, italic, inline code, lists, quotes, tables, links and horizontal rules. HTML is not supported.'));
  })(),
  h('div', { class: 'row' }, f('SEO title', inp('seo_title', a.seo_title)), f('SEO description', inp('seo_description', a.seo_description))),
  h('div', { class: 'row' }, f('Author', sel('author_id', auths.map((x) => [x.id, x.name]), a.author_id || 'editorial-team')), f('Category', sel('category_id', [['', '—'], ...cats.map((x) => [x.id, x.name])], a.category_id)), f('Industry', sel('industry_id', [['', '—'], ...inds.map((x) => [x.id, x.name])], a.industry_id))),
  h('fieldset', {}, h('legend', {}, 'Tags (max 10)'), tags.length ? tags.map((t) => h('label', { style: 'display:inline-block;margin-right:12px;font-weight:400' }, h('input', { type: 'checkbox', name: 'tag', value: t.id, checked: a.tag_ids.includes(t.id), style: 'width:auto' }), ' ' + t.name)) : h('span', { class: 'muted' }, 'No tags yet (Taxonomy page).')),
  h('div', { class: 'actions' }, h('button', {}, 'Save')));
  const fieldMap = Object.fromEntries([...form.elements].filter(e => e.name).map(e => [e.name,e]));
  const importer = importPanel(form, fieldMap);
  form.insertBefore(importer, form.firstChild);
  const parts = [h('h1', {}, isNew ? 'New article' : a.title), form];
  if (!isNew) {
    const setStatus = (to) => guard(async () => { await api('POST', `articles/${id}/status`, { status: to }); say(`Status: ${to}.`); articleEdit(id); });
    const next = { draft: [['in_review', 'Send to review']], in_review: [['published', 'Publish'], ['draft', 'Back to draft']], published: [['draft', 'Unpublish']] }[a.status] || [];
    const revs = (await api('GET', `articles/${id}/revisions`)).items;
    parts.push(h('h2', {}, 'Workflow ', tag(a.status)), h('div', { class: 'actions' }, next.map(([to, t]) => h('button', { onclick: setStatus(to) }, t)), h('a', { class: 'btn ghost', href: '/preview/' + id, target: '_blank', rel: 'noopener' }, 'Preview'),
      h('button', { class: 'danger', onclick: guard(async () => { if (confirm('Delete this article? It is soft-deleted and can be restored in the database.')) { await api('DELETE', 'articles/' + id); go('#/articles'); } }) }, 'Delete')),
      h('h2', {}, 'Revisions'), revs.length ? h('table', {}, h('tbody', {}, revs.map((r) => h('tr', {}, h('td', {}, r.created_at.replace('T', ' ').slice(0, 19)), h('td', {}, r.actor))))) : h('p', { class: 'muted' }, 'None yet.'));
  }
  app.replaceChildren(...parts);
}

// ---------- Vendors ----------
async function vendorList() {
  const { items } = await api('GET', 'vendors');
  app.replaceChildren(h('h1', {}, 'Vendors'), h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/vendors/new' }, 'New vendor')),
    h('table', {}, h('tbody', {}, items.map((v) => h('tr', {}, h('td', {}, h('a', { href: '#/vendors/' + v.id }, v.name)), h('td', {}, tag(v.status)), h('td', {}, v.updated_at.slice(0, 10)))))));
}
async function vendorEdit(id) {
  const isNew = id === 'new'; const v = isNew ? {} : await api('GET', 'vendors/' + id);
  const form = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); const s = isNew ? await api('POST', 'vendors', read(form)) : await api('PUT', 'vendors/' + id, read(form)); say('Saved.'); if (isNew) go('#/vendors/' + s.id); else vendorEdit(id); }) },
    h('div', { class: 'row' }, f('Name', inp('name', v.name)), f('Slug', inp('slug', v.slug)), f('Website (https://…)', inp('website_url', v.website_url))), f('Summary (facts only, no ratings)', area('summary', v.summary)), h('div', { class: 'actions' }, h('button', {}, 'Save')));
  const parts = [h('h1', {}, isNew ? 'New vendor' : v.name), form];
  if (!isNew) {
    const to = v.status === 'published' ? 'draft' : 'published';
    parts.push(h('h2', {}, 'Status ', tag(v.status)), h('div', { class: 'actions' }, h('button', { onclick: guard(async () => { await api('POST', `vendors/${id}/status`, { status: to }); vendorEdit(id); }) }, to === 'published' ? 'Publish' : 'Unpublish'), h('a', { class: 'btn ghost', href: '/vendors/' + v.slug + '/', target: '_blank', rel: 'noopener' }, 'Public page')));
    parts.push(h('h2', {}, 'Pricing (every row needs a source and a check date)'), h('table', {}, h('thead', {}, h('tr', {}, ['Plan', 'Price', 'Billing', 'Checked', 'Source', ''].map((t) => h('th', {}, t)))), h('tbody', {}, v.pricing.map((p) => h('tr', {}, h('td', {}, p.plan_name), h('td', {}, p.price_amount === null ? 'Contact vendor' : `${p.currency} ${p.price_amount}${p.unit ? ' ' + p.unit : ''}`), h('td', {}, p.billing_period), h('td', {}, p.verified_at), h('td', {}, p.source_url),
      h('td', {}, h('button', { class: 'danger', onclick: guard(async () => { await api('DELETE', `vendors/${id}/pricing/${p.id}`); vendorEdit(id); }) }, 'Delete')))))));
    const pf = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); const x = read(pf); await api('POST', `vendors/${id}/pricing`, { ...x, price_amount: x.price_amount === '' ? null : x.price_amount }); vendorEdit(id); }) },
      h('fieldset', {}, h('legend', {}, 'Add price'), h('div', { class: 'row' }, f('Plan', inp('plan_name')), f('Amount (blank = contact vendor)', inp('price_amount')), f('Currency (USD)', inp('currency', 'USD')), f('Billing', sel('billing_period', [['month', 'month'], ['year', 'year'], ['one_time', 'one time'], ['custom', 'custom']], 'month')), f('Unit (per user)', inp('unit')), f('Source URL', inp('source_url')), f('Checked on', inp('verified_at', TODAY))), f('Notes', inp('notes')), h('div', { class: 'actions' }, h('button', {}, 'Add price'))));
    parts.push(pf, h('div', { class: 'actions' }, h('button', { class: 'danger', onclick: guard(async () => { if (confirm('Delete this vendor?')) { await api('DELETE', 'vendors/' + id); go('#/vendors'); } }) }, 'Delete vendor')));
  }
  app.replaceChildren(...parts);
}

// ---------- Comparisons ----------
async function comparisonList() {
  const { items } = await api('GET', 'comparisons');
  app.replaceChildren(h('h1', {}, 'Comparisons'), h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/comparisons/new' }, 'New comparison')),
    h('table', {}, h('tbody', {}, items.map((c) => h('tr', {}, h('td', {}, h('a', { href: '#/comparisons/' + c.id }, c.title)), h('td', {}, tag(c.status)), h('td', {}, c.updated_at.slice(0, 10)))))));
}
async function comparisonEdit(id) {
  const isNew = id === 'new'; const c = isNew ? {} : await api('GET', 'comparisons/' + id);
  const form = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); const s = isNew ? await api('POST', 'comparisons', read(form)) : await api('PUT', 'comparisons/' + id, read(form)); say('Saved.'); if (isNew) go('#/comparisons/' + s.id); else comparisonEdit(id); }) },
    h('div', { class: 'row' }, f('Title', inp('title', c.title)), f('Slug', inp('slug', c.slug))), f('Summary', area('summary', c.summary)), f('Methodology (what was checked, when, and what was not)', area('methodology', c.methodology)), h('div', { class: 'actions' }, h('button', {}, 'Save')));
  const parts = [h('h1', {}, isNew ? 'New comparison' : c.title), form];
  if (!isNew) {
    const reload = () => comparisonEdit(id); const locked = c.status === 'published'; const to = locked ? 'draft' : 'published';
    parts.push(h('h2', {}, 'Status ', tag(c.status)), h('div', { class: 'actions' }, h('button', { onclick: guard(async () => { await api('POST', `comparisons/${id}/status`, { status: to }); reload(); }) }, locked ? 'Unpublish (needed to change structure)' : 'Publish'), h('a', { class: 'btn ghost', href: '/compare/' + c.slug + '/', target: '_blank', rel: 'noopener' }, 'Public page')));
    const vendors = (await api('GET', 'vendors')).items.filter((v) => v.status === 'published');
    const af = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); await api('POST', `comparisons/${id}/criteria`, read(af)); reload(); }) }, h('div', { class: 'row' }, f('Add criterion', inp('label')), h('div', {}, h('label', {}, '\u00a0'), h('button', { disabled: locked }, 'Add criterion'))));
    const vf = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); await api('POST', `comparisons/${id}/items`, read(vf)); reload(); }) }, h('div', { class: 'row' }, f('Add product (published vendors)', sel('vendor_id', vendors.map((v) => [v.id, v.name]))), h('div', {}, h('label', {}, '\u00a0'), h('button', { disabled: locked || !vendors.length }, 'Add product'))));
    const byKey = Object.fromEntries(c.cells.map((k) => [k.item_id + ':' + k.criterion_id, k]));
    const chip = (text, path) => h('span', { class: 'tag', style: 'margin-right:8px' }, text, ' ', h('button', { class: 'danger', disabled: locked, 'aria-label': 'Remove ' + text, style: 'padding:0 6px', onclick: guard(async () => { await api('DELETE', path); reload(); }) }, '×'));
    parts.push(h('h2', {}, 'Table'), af, vf,
      h('p', {}, h('b', {}, 'Criteria: '), c.criteria.length ? c.criteria.map((k) => chip(k.label, `comparisons/${id}/criteria/${k.id}`)) : h('span', { class: 'muted' }, 'none yet')),
      h('p', {}, h('b', {}, 'Products: '), c.items.length ? c.items.map((i) => chip(i.vendor_name, `comparisons/${id}/items/${i.id}`)) : h('span', { class: 'muted' }, 'none yet')));
    if (c.items.length && c.criteria.length) {
      parts.push(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Criterion'), c.items.map((i) => h('th', {}, i.vendor_name)))),
        h('tbody', {}, c.criteria.map((k) => h('tr', {}, h('th', {}, k.label),
          c.items.map((i) => { const x = byKey[i.id + ':' + k.id]; return h('td', {}, x ? [x.value, h('br'), h('span', { class: 'muted' }, x.verified_at)] : h('span', { class: 'muted' }, 'missing'), h('br'), h('button', { class: 'ghost', onclick: () => cellForm(id, i, k, x, reload) }, x ? 'Edit' : 'Set')); }))))));
    }
    parts.push(h('div', { id: 'cellform' }), h('div', { class: 'actions' }, h('button', { class: 'danger', onclick: guard(async () => { if (confirm('Delete this comparison?')) { await api('DELETE', 'comparisons/' + id); go('#/comparisons'); } }) }, 'Delete comparison')));
  }
  app.replaceChildren(...parts);
}
function cellForm(id, item, crit, x, reload) {
  const cf = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); await api('PUT', `comparisons/${id}/cells`, { ...read(cf), item_id: item.id, criterion_id: crit.id }); reload(); }) },
    h('fieldset', {}, h('legend', {}, `${item.vendor_name} — ${crit.label}`), f('Value (a fact, not a rating)', inp('value', x?.value)), f('Source URL', inp('source_url', x?.source_url)), f('Checked on', inp('verified_at', x?.verified_at || TODAY)), h('div', { class: 'actions' }, h('button', {}, 'Save fact'))));
  document.getElementById('cellform').replaceChildren(cf); cf.scrollIntoView();
}

// ---------- Taxonomy ----------
async function taxonomy() {
  const kinds = [['categories', 'Categories'], ['tags', 'Tags'], ['industries', 'Industries'], ['authors', 'Authors']];
  const blocks = await Promise.all(kinds.map(async ([k, label]) => {
    const { items } = await api('GET', k); const isAuthor = k === 'authors';
    const form = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); await api('POST', k, read(form)); taxonomy(); }) }, h('div', { class: 'row' }, f('Name', inp('name')), isAuthor ? f('Bio', inp('bio')) : f('Slug', inp('slug')), h('div', {}, h('label', {}, '\u00a0'), h('button', {}, 'Add'))));
    return h('section', {}, h('h2', {}, label), h('table', {}, h('tbody', {}, items.map((x) => h('tr', {}, h('td', {}, x.name), h('td', { class: 'muted' }, x.slug || ''), h('td', {}, x.id === 'editorial-team' ? '' : h('button', { class: 'danger', onclick: guard(async () => { await api('DELETE', `${k}/${x.id}`); taxonomy(); }) }, 'Delete')))))), form);
  }));
  app.replaceChildren(h('h1', {}, 'Taxonomy'), ...blocks);
}

// ---------- Media ----------
async function media() {
  const { items } = await api('GET', 'media'); const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' }); const alt = inp('alt');
  const up = h('form', { onsubmit: guard(async (ev) => { ev.preventDefault(); const fl = file.files[0]; if (!fl) throw new Error('Choose a PNG, JPEG, or WebP file (max 5 MB).');
    await api('POST', `media?filename=${encodeURIComponent(fl.name)}&alt=${encodeURIComponent(alt.value)}`, await fl.arrayBuffer(), { 'Content-Type': fl.type }); say('Uploaded.'); media(); }) },
    h('fieldset', {}, h('legend', {}, 'Upload image'), f('File', file), f('Alt text (describe the image)', alt), h('div', { class: 'actions' }, h('button', {}, 'Upload'))));
  app.replaceChildren(h('h1', {}, 'Media'), up, h('table', {}, h('thead', {}, h('tr', {}, ['File', 'Alt', 'Markdown for articles', ''].map((t) => h('th', {}, t)))), h('tbody', {}, items.map((m) => h('tr', {}, h('td', {}, h('a', { href: m.url, target: '_blank', rel: 'noopener' }, m.filename)), h('td', {}, m.alt), h('td', {}, h('code', {}, `![${m.alt}](${m.url})`)),
    h('td', {}, h('button', { class: 'danger', onclick: guard(async () => { await api('DELETE', 'media/' + m.id); media(); }) }, 'Delete')))))));
}

// ---------- Router ----------
const SECTIONS = [['articles', 'Articles'], ['prompt', 'Prompt Studio'], ['vendors', 'Vendors'], ['comparisons', 'Comparisons'], ['taxonomy', 'Taxonomy'], ['media', 'Media']];
const routes = { articles: [articleList, articleEdit], prompt: [promptStudio], vendors: [vendorList, vendorEdit], comparisons: [comparisonList, comparisonEdit], taxonomy: [taxonomy], media: [media] };
async function route() {
  const [sec, id] = (location.hash.replace(/^#\//, '').split('?')[0] || 'articles').split('/'); const r = routes[sec] || routes.articles;
  document.getElementById('nav').replaceChildren(...SECTIONS.map(([k, t]) => h('a', { href: '#/' + k, 'aria-current': k === sec ? 'page' : false }, t)));
  say(''); try { await (id && r[1] ? r[1](id) : r[0]()); } catch (e) { app.replaceChildren(h('h1', {}, 'Something went wrong')); say(e.message, true); }
}
addEventListener('hashchange', route); route();
