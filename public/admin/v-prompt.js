// Prompt Builder screen: pick a kind, fill the context, copy the prompt into any AI, paste the reply into "Import from AI".
// Nothing is stored or sent anywhere; the prompt is built in the browser from the same lists the admin already loaded.
import { h, api, say, f, inp, area, sel, icon, copyText, TODAY, fmtDate } from './lib.js';
import { PILLARS } from './fields.js';
import { KINDS, TONES, AUDIENCES, LENGTHS, FORMATS, INTERNAL_PAGES, buildPrompt } from './promptBuilder.js';

const S = { kind: 'article', pillar: 'cost-guides', format: 'auto', tone: TONES[0], audience: AUDIENCES[0], len: LENGTHS[1], opinion: 'auto', research: true, vendorIds: [], pages: [], links: [], imgs: [], title: '', topic: '', industryFocus: '', region: '', authorId: 'editorial-team', facts: '', srcs: '', extra: '', articleId: '', vendorName: '', website: '', tax: 'category', taxId: '', taxName: '' };
const NEXT_STEP = { article: ['#/articles/new', 'New article'], seo: null, vendor: ['#/vendors/new', 'New vendor'], comparison: ['#/comparisons/new', 'New comparison'], taxonomy: ['#/taxonomy', 'Taxonomy'] };

export async function promptBuilder() {
  const [cats, inds, auths, tags, arts, mediaR, vends] = await Promise.all(['categories', 'industries', 'authors', 'tags'].map((k) => api('GET', k).then((r) => r.items)).concat([api('GET', 'articles').then((r) => r.items), api('GET', 'media').then((r) => r.items), api('GET', 'vendors').then((r) => r.items.filter((x) => x.status === 'published'))]));
  const vendorData = {}; let article = null; const out = h('textarea', { class: 'out', readonly: true, rows: 22, 'aria-label': 'Generated prompt' }); const meta = h('small', { class: 'dim' }); const warn = h('div', { class: 'imp-out' });
  const ctx = () => ({ today: TODAY, pillars: PILLARS, categories: cats, industries: inds, authors: auths, tags, vendors: vends, vendorData, published: arts.filter((a) => a.status === 'published'), media: mediaR, article, taxonomyItems: { category: cats, industry: inds, tag: tags }[S.tax] || [] });
  const update = () => {
    const p = buildPrompt(S.kind, { ...S, author: auths.find((a) => a.id === S.authorId)?.name || '' }, ctx()); out.value = p; meta.textContent = `${p.length.toLocaleString()} characters`;
    const w = []; if (!S.facts.trim() && !S.research) w.push('No raw facts and research is off: the AI will have nothing to work from. Add facts or turn research on.');
    if (S.kind === 'article' && !S.title.trim()) w.push('Fill in the working title so the AI knows the intent.'); if (S.kind === 'seo' && !article) w.push('Choose an article first.');
    warn.replaceChildren(...w.map((t) => h('p', { class: 'bad-box' }, t)));
  };
  const on = (el, key, ev = 'input') => { el.addEventListener(ev, () => { S[key] = el.type === 'checkbox' ? el.checked : el.value; update(); }); return el; };
  const text = (label, key, rows, ph, hint) => f(label, on(area(key, S[key], rows, { placeholder: ph }), key), hint);
  const one = (label, key, opts) => f(label, on(sel(key, opts, S[key]), key, 'change'));
  const checks = (title, key, rows, hint) => h('fieldset', { class: 'pick' }, h('legend', {}, title), hint ? h('small', { class: 'dim block' }, hint) : null, rows.length ? rows.map(([id, label, extra]) => h('label', { class: 'cb' }, h('input', { type: 'checkbox', checked: S[key].includes(id), onchange: async (e) => {
      S[key] = e.target.checked ? [...S[key], id] : S[key].filter((x) => x !== id);
      if (key === 'vendorIds' && e.target.checked && !vendorData[id]) { try { vendorData[id] = await api('GET', 'vendors/' + id); } catch (er) { say(er.message, true); } } update(); } }), h('span', {}, label, extra ? h('small', { class: 'dim block' }, extra) : null))) : h('small', { class: 'dim' }, 'Nothing available yet.'));
  const researchBox = () => h('label', { class: 'cb sw' }, h('input', { type: 'checkbox', checked: S.research, onchange: (e) => { S.research = e.target.checked; update(); } }), h('span', {}, h('b', {}, 'Let the AI research'), h('small', { class: 'dim block' }, 'On: it clarifies thin or conflicting facts from official sources and lists them. Off: it uses only your facts and marks gaps [VERIFY].')));
  const extras = () => [text('Extra instructions (optional)', 'extra', 3, 'e.g. mention the TCO calculator in the closing section')];

  const fields = () => {
    if (S.kind === 'article') return [f('Working title or topic', on(inp('title', S.title, 'text', { placeholder: 'e.g. ERP total cost of ownership: what to include' }), 'title')),
      h('div', { class: 'row2' }, f('Pillar', (() => { const s = sel('pillar', PILLARS.map((p) => [p.id, p.name]), S.pillar); s.addEventListener('change', () => { S.pillar = s.value; update(); }); return s; })()),
        one('Format', 'format', [['auto', 'Auto: follow pillar and title'], ...Object.entries(FORMATS).map(([k, v]) => [k, v.label])])),
      h('div', { class: 'row2' }, one('Tone', 'tone', TONES.map((x) => [x, x])), one('Audience', 'audience', AUDIENCES.map((x) => [x, x])), one('Body length', 'len', LENGTHS.map((x) => [x, x])), one('Editorial assessment', 'opinion', [['auto', 'Automatic'], ['yes', 'Include a labelled assessment'], ['no', 'Facts only']])),
      h('div', { class: 'row2' }, f('Topic area', on(inp('topic', S.topic, 'text', { placeholder: 'e.g. ERP, accounting software, payroll' }), 'topic')), one('Industry focus', 'industryFocus', [['', '\u2014 none \u2014'], ...inds.map((x) => [x.name, x.name])]), f('Region and currency', on(inp('region', S.region, 'text', { placeholder: 'e.g. Global, USD' }), 'region')), one('Author', 'authorId', auths.map((x) => [x.id, x.name]))),
      researchBox(), text('Raw facts and notes (the only facts the AI may use)', 'facts', 8, 'Paste facts, figures with their source, vendor documentation extracts, your own analysis\u2026'),
      checks('Vendor records to use as sourced facts', 'vendorIds', vends.map((v) => [v.id, v.name, v.website_url]), 'Published vendors only. Their summary and every sourced price row go into the prompt.'),
      checks('Internal pages the AI may link to', 'pages', INTERNAL_PAGES.map(([p, n]) => [p, n, p])), checks('Published articles it may link to', 'links', arts.filter((a) => a.status === 'published').slice(0, 40).map((a) => [a.id, a.title, `/${a.pillar}/${a.slug}/`])),
      checks('Images it may insert', 'imgs', mediaR.slice(0, 30).map((m) => [m.id, m.alt || m.filename, m.url])), text('Sources and references you want cited (one per line)', 'srcs', 3, 'Source name, URL, what it supports'), ...extras()];
    if (S.kind === 'seo') return [f('Article', (() => { const s = sel('articleId', [['', '\u2014 choose an article \u2014'], ...arts.map((a) => [a.id, `${a.title} (${a.status.replace('_', ' ')})`])], S.articleId); s.addEventListener('change', async () => { S.articleId = s.value; article = null; update(); if (s.value) { try { article = await api('GET', 'articles/' + s.value); } catch (e) { say(e.message, true); } update(); } }); return s; })()),
      article ? h('p', { class: 'dim' }, `Verified ${article.verified_at ? fmtDate(article.verified_at) : 'never'} \u00b7 ${article.body_md.length.toLocaleString()} characters of body${article.body_md.length > 8000 ? ' (the prompt includes the first 8,000)' : ''}.`) : null, ...extras()];
    if (S.kind === 'vendor') return [h('div', { class: 'row2' }, f('Vendor or product name', on(inp('vendorName', S.vendorName), 'vendorName')), f('Website (https://\u2026)', on(inp('website', S.website), 'website'))), researchBox(), text('Raw facts and documentation links', 'facts', 8, 'What the vendor states about the product, with the page it comes from\u2026'), ...extras()];
    if (S.kind === 'comparison') return [checks('Products to compare', 'vendorIds', vends.map((v) => [v.id, v.name, v.website_url]), 'Published vendors only.'), researchBox(), text('Goal of the comparison and facts', 'facts', 8, 'Who is deciding what; any criteria you already know matter\u2026'), ...extras()];
    return [h('div', { class: 'row2' }, one('Type', 'tax', [['category', 'Category'], ['industry', 'Industry'], ['tag', 'Tag']]), f('Existing entry (optional)', (() => { const items = { category: cats, industry: inds, tag: tags }[S.tax]; const s = sel('taxId', [['', '\u2014 new entry \u2014'], ...items.map((x) => [x.id, x.name])], S.taxId); s.addEventListener('change', () => { S.taxId = s.value; update(); }); return s; })())),
      f('Name (for a new entry)', on(inp('taxName', S.taxName), 'taxName')), one('Tone', 'tone', TONES.map((x) => [x, x])), researchBox(), text('Notes on scope', 'facts', 5, 'What belongs in it, what does not\u2026'), ...extras()];
  };

  const panel = h('div', { class: 'pb-form' }); const draw = () => { panel.replaceChildren(...fields().filter(Boolean)); update(); };
  const kinds = h('div', { class: 'kinds', role: 'tablist', 'aria-label': 'What to write' });
  const drawKinds = () => kinds.replaceChildren(...KINDS.map(([k, t, d]) => h('button', { type: 'button', role: 'tab', 'aria-selected': S.kind === k, class: 'kind' + (S.kind === k ? ' on' : ''), onclick: () => { S.kind = k; drawKinds(); draw(); } }, h('b', {}, t), h('small', {}, d))));
  const steps = () => { const n = NEXT_STEP[S.kind]; return h('ol', { class: 'steps' }, h('li', {}, 'Copy the prompt.'), h('li', {}, 'Paste it into your AI (with web browsing on if you enabled research).'), h('li', {}, S.kind === 'seo' ? 'Copy the whole reply, open the article, and paste it into Import from AI.' : 'Copy the whole reply, open the editor, and paste it into Import from AI.'), n ? h('li', {}, h('a', { class: 'lnk', href: n[0] }, n[1] + ' \u2192')) : null); };
  const stepsHost = h('div'); const redrawSteps = () => stepsHost.replaceChildren(steps());
  kinds.addEventListener('click', redrawSteps);
  drawKinds(); draw(); redrawSteps();
  const result = h('aside', { class: 'card2 pb-out' }, h('h2', {}, icon('spark'), 'Your prompt'), warn, out, h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { await copyText(out.value); say('Prompt copied. Paste it into your AI.'); } }, icon('copy', 14), 'Copy prompt'), meta), stepsHost);
  return [h('div', { class: 'ph-head' }, h('div', {}, h('h1', {}, 'Prompt Builder'), h('p', { class: 'dim' }, 'Writes the prompt for you. It knows WarihKarya\u2019s pillars, editorial rules, Markdown dialect and your vendor data, and the reply imports straight into the editors.'))),
    kinds, h('div', { class: 'pb' }, h('section', { class: 'card2' }, panel), result)];
}
