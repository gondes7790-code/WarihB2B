// Pure logic shared by the Prompt Builder and the "Import from AI" boxes (no DOM, no network, tested in test/admin-tools.test.mjs).
// One source of truth for the `@@ Label` markers: the prompt asks the AI to write them, the importer reads the same names.
// The Markdown dialect is the one worker/md.ts renders: ## / ### headings, paragraphs, "- " bullets, **bold**, links, /media/ images. Nothing else.

export const PILLARS = [
  { id: 'software-reviews', name: 'Software Reviews', slug: 'software-reviews', scope: 'Open evaluation frameworks and sourced facts for business software (accounting, CRM, ERP, HRIS, project management). No scores, ratings or rankings.' },
  { id: 'cost-guides', name: 'Cost Guides', slug: 'cost-guides', scope: 'Cost components, implementation and operating cost, ROI and TCO: how to structure an estimate with your own verifiable quotes, not market benchmarks.' },
  { id: 'templates-tools', name: 'Templates & Tools', slug: 'templates-tools', scope: 'Calculators, checklists and templates that run in the reader\u2019s browser, and how to use them well.' },
  { id: 'industries', name: 'Industries', slug: 'industries', scope: 'The operational questions that matter in a sector (manufacturing, retail, logistics, construction, hospitality, professional services).' },
];

export const LIMITS = { title: 160, slug: 80, summary: 400, body: 100000, seo_title: 70, seo_description: 170, tags: 10, tag: 80, name: 80, description: 400, vendor_name: 120, vendor_summary: 600, comparison_summary: 600, methodology: 2000 };
export const STALE_DAYS = 90;

export const LABEL = {
  title: 'Title', slug: 'Slug', pillar: 'Pillar', category: 'Category', industry: 'Industry', summary: 'Summary', body: 'Body', tags: 'Tags', author: 'Author',
  verified: 'Verified date', seo_title: 'SEO title', seo_description: 'SEO description', notes: 'Editor notes',
  name: 'Name', website: 'Website', description: 'Description', methodology: 'Methodology',
};
// Order = order the AI writes them and the editor shows them.
export const FIELD_SETS = {
  article: ['title', 'slug', 'pillar', 'category', 'industry', 'summary', 'body', 'tags', 'author', 'verified', 'seo_title', 'seo_description', 'notes'],
  seo: ['summary', 'seo_title', 'seo_description', 'tags', 'notes'],
  vendor: ['name', 'slug', 'website', 'summary', 'notes'],
  comparison: ['title', 'slug', 'summary', 'methodology', 'notes'],
  taxonomy: ['name', 'slug', 'description', 'notes'],
};

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
const ALIAS = {
  title: ['headline', 'articletitle'], slug: ['urlslug'], pillar: ['section', 'contentpillar'], category: [], industry: ['sector'],
  summary: ['executivesummary', 'excerpt', 'abstract', 'intro'], body: ['bodymarkdown', 'bodymd', 'content', 'article', 'text'], tags: ['keywords', 'tag'], author: ['writer', 'byline'],
  verified: ['verifieddate', 'verifiedat', 'lastverified', 'checkeddate', 'datechecked'], seo_title: ['seotitle', 'metatitle'], seo_description: ['seodescription', 'metadescription'],
  notes: ['editornotes', 'notesforeditor', 'editorsnotes'], name: ['vendorname', 'categoryname'], website: ['websiteurl', 'url', 'site'], description: ['desc'], methodology: ['method', 'researchmethod'],
};
const KEYS = new Map();
for (const k of Object.keys(LABEL)) { KEYS.set(norm(LABEL[k]), k); for (const a of ALIAS[k] || []) KEYS.set(a, k); }

export function slugify(s, max = LIMITS.slug) {
  return String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '');
}
export function matchOption(value, options) {
  const n = norm(value); if (!n) return null;
  return options.find((o) => o.id === value || norm(o.name) === n || (o.slug && norm(o.slug) === n)) || null;
}
export function normalizeDate(v) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(v ?? '').trim()); if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; const d = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
export const daysSince = (iso, today = new Date().toISOString().slice(0, 10)) => Math.floor((Date.parse(today + 'T00:00:00Z') - Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z')) / 86400000);

// ---------- @@ block parser ----------
const HEAD = /^\s*@@\s*([^:\n]+?)\s*(?::[ \t]*(.*?))?\s*$/;
const ONE_LINE = ['title', 'slug', 'pillar', 'category', 'industry', 'summary', 'seo_title', 'seo_description', 'author', 'verified', 'name', 'website', 'description'];
function clean(k, v) {
  if (ONE_LINE.includes(k)) return v.replace(/\s+/g, ' ').trim();
  if (k === 'tags') return [...new Set(v.split(/[,\n]/).map((t) => t.replace(/^[\s\-*\u2022#]+/, '').trim()).filter(Boolean))].join(', ');
  return v.trim();
}
/** Reads an AI reply: one block (may sit inside a ```markdown fence) of `@@ Label` markers followed by the value. "-" means empty and is skipped. */
export function parseFields(src) {
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n'); const out = { fields: {}, skipped: [], unknown: [] };
  const first = lines.findIndex((l) => HEAD.test(l)); if (first < 0) return out;
  let end = lines.length;
  if (first > 0 && /^\s*`{3,}[\w-]*\s*$/.test(lines[first - 1])) { let e = lines.length - 1; while (e > first && !lines[e].trim()) e--; if (/^\s*`{3,}\s*$/.test(lines[e])) end = e; }
  let cur = null;
  const flush = () => {
    if (!cur) return; const v = cur.buf.join('\n').trim();
    if (!cur.key) out.unknown.push(cur.label); else if (!v || v === '-') out.skipped.push(cur.key);
    else { const c = clean(cur.key, v); if (c) out.fields[cur.key] = c; else out.skipped.push(cur.key); }
  };
  for (let i = first; i < end; i++) {
    const m = HEAD.exec(lines[i]);
    if (m) { flush(); cur = { label: m[1], key: KEYS.get(norm(m[1])) ?? null, buf: m[2] ? [m[2]] : [] }; } else cur.buf.push(lines[i]);
  }
  flush(); return out;
}

// ---------- Markdown normalizer: AI output -> the dialect the site renders ----------
const SAFE_URL = /^(https?:\/\/|\/(?!\/))[^\s"'<>`\\]*$/;
const MEDIA_IMG = /^\/media\/[0-9a-f-]{36}\.(png|jpg|webp)$/;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function normalizeBody(src, opts = {}) {
  const W = new Map(); const bump = (key, msg) => { const w = W.get(key) || { key, n: 0, msg }; w.n++; W.set(key, w); };
  const titleN = norm(opts.title || '');
  const outsideUrls = (s, fn) => s.split(/(\]\([^)]*\))/).map((p, i) => (i % 2 ? p : fn(p))).join('');
  const inline = (t) => {
    let s = t; const rep = (re, to, key, msg) => { const n = s.replace(re, to); if (n !== s) bump(key, msg); s = n; };
    rep(/<\/?[a-z][^>]*>/gi, '', 'html', (n) => `Removed HTML tags (${plural(n, 'line')}); raw HTML is shown as text on the site.`);
    rep(/!\[[^\]]*\]\([^)]*\)/g, '', 'inline-image', (n) => `Removed ${plural(n, 'image')} that were not on their own line.`);
    s = outsideUrls(s, (seg) => {
      let x = seg; const r = (re, to, key, msg) => { const y = x.replace(re, to); if (y !== x) bump(key, msg); x = y; };
      r(/`([^`]*)`/g, '$1', 'code-inline', (n) => `Removed inline code marks (${plural(n, 'line')}).`);
      r(/~~([^~]+)~~/g, '$1', 'strike', (n) => `Removed strikethrough (${plural(n, 'line')}).`);
      x = x.replace(/__([^_]+)__/g, '**$1**');
      r(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1$2', 'italic', (n) => `Removed italics (${plural(n, 'line')}); the site has none.`);
      r(/(^|\W)_([^_\s][^_]*?)_(?!\w)/g, '$1$2', 'italic', (n) => `Removed italics (${plural(n, 'line')}); the site has none.`);
      r(/\p{Extended_Pictographic}\uFE0F?/gu, '', 'emoji', (n) => `Removed emoji (${plural(n, 'line')}).`);
      return x;
    });
    s = s.replace(/\[([^\]]+)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/g, (_m, text, url) => { if (SAFE_URL.test(url)) return `[${text}](${url})`; bump('link', (n) => `Turned ${plural(n, 'link')} with unsupported addresses into plain text (only https://, http:// and /paths work).`); return text; });
    return s.replace(/[ \t]+$/, '');
  };
  const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n'); const out = []; let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) { if (!fence) bump('fence', (n) => `Removed ${plural(n, 'code block')} marker; the content is kept as normal paragraphs.`); fence = !fence; continue; }
    if (fence) { out.push(line.trim() ? inline(line.trim()) : ''); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]); i--;
      bump('table', (n) => `Converted ${plural(n, 'table')} to bullet lists; the site cannot render tables.`);
      const parsed = rows.filter((r) => !/^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(r)).map(cells); const head = parsed[0] || []; const data = parsed.length > 1 ? parsed.slice(1) : parsed;
      if (out.length && out[out.length - 1] !== '') out.push('');
      for (const r of data) {
        const lead = (r[0] || '').replace(/\*/g, '').trim(); const rest = r.slice(1).map((c, j) => (c ? (head[j + 1] && data !== parsed ? `${head[j + 1]}: ${c}` : c) : '')).filter(Boolean);
        const item = `${lead ? `**${lead}**` : ''}${rest.length ? `${lead ? ' \u2014 ' : ''}${inline(rest.join('; '))}` : ''}`.trim(); if (item) out.push('- ' + item);
      }
      out.push(''); continue;
    }
    if (!line.trim()) { out.push(''); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { bump('hr', (n) => `Removed ${plural(n, 'horizontal rule')}.`); continue; }
    const hd = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (hd) {
      const level = hd[1].length; const text = inline(hd[2]).slice(0, 160);
      if (level === 1) { if (!titleN || norm(text) === titleN) { bump('h1-dup', () => 'Removed the repeated title heading; the Title field is already the page H1.'); continue; } bump('h1', (n) => `Turned ${plural(n, 'H1 heading')} into H2 (one H1 per page).`); out.push('## ' + text); continue; }
      if (level >= 4) bump('deep', (n) => `Flattened ${plural(n, 'heading')} deeper than H3 to H3.`);
      out.push((level === 2 ? '## ' : '### ') + text); continue;
    }
    const img = /^\s*!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)\s*$/.exec(line);
    if (img) { if (MEDIA_IMG.test(img[2])) out.push(`![${img[1].slice(0, 200)}](${img[2]})`); else bump('image', (n) => `Removed ${plural(n, 'image')} that are not from the Media library (/media/<id>.png|jpg|webp).`); continue; }
    const q = /^\s*>\s?(.*)$/.exec(line); if (q) { bump('quote', (n) => `Removed quote markers (${plural(n, 'line')}); the text is kept.`); out.push(q[1].trim() ? inline(q[1].trim()) : ''); continue; }
    const num = /^\s*\d{1,3}[.)]\s+(.*)$/.exec(line);
    if (num) { bump('numbered', (n) => `Converted ${plural(n, 'numbered item')} to bullets; the site has no numbered lists (order is kept).`); out.push('- ' + inline(num[1].trim())); continue; }
    const li = /^(\s*)[-*+\u2022]\s+(.*)$/.exec(line);
    if (li) {
      if (li[1].replace(/\t/g, '  ').length >= 2) bump('nested', (n) => `Flattened ${plural(n, 'nested bullet')}; nested lists are not supported.`);
      const t = inline(li[2].trim()); if (t.length > 500) bump('long', (n) => `${plural(n, 'bullet')} longer than 500 characters will render as a plain paragraph; split them.`); out.push('- ' + t); continue;
    }
    out.push(inline(line.trim()));
  }
  const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text, warnings: [...W.values()].map((w) => ({ key: w.key, n: w.n, text: w.msg(w.n) })) };
}

export function bodyStats(md) {
  const t = String(md ?? '').trim(); const words = t ? t.split(/\s+/).length : 0;
  return { words, minutes: Math.max(1, Math.ceil(words / 200)), headings: (t.match(/^##\s+/gm) || []).length };
}

// ---------- Editorial checks (mirror of the server publish gate + WarihKarya editorial policy) ----------
/** level: 'bad' blocks publishing (server rule), 'warn' is an editorial reminder, 'ok' is satisfied. */
export function editorialChecks(f, today = new Date().toISOString().slice(0, 10)) {
  const out = []; const body = String(f.body_md ?? ''); const add = (level, text, gate = false) => out.push({ level, text, gate });
  add(String(f.summary ?? '').trim() ? 'ok' : 'bad', 'Summary written', true);
  add(body.trim().length >= 50 ? 'ok' : 'bad', 'Body has at least 50 characters', true);
  add(String(f.seo_description ?? '').trim() ? 'ok' : 'bad', 'SEO description written', true);
  add(f.verified_at ? 'ok' : 'bad', 'Verified date set (when the facts were last checked)', true);
  const markers = body.match(/\[VERIFY:[^\]]*\]/g) || [];
  if (markers.length) add('warn', `${plural(markers.length, 'unresolved [VERIFY] marker')}: check each fact, then delete the marker.`);
  if (/(\$|\u20ac|\u00a3|\bUSD\b|\bEUR\b|\bIDR\b|\bRp\.?\s?\d|\d\s?%|\bpercent\b)/i.test(body) && !/https?:\/\//.test(body)) add('warn', 'Figures or prices appear but the body has no source link. Add the source and the date checked.');
  const sup = [...new Set((body.match(/\b(best|top[- ]rated|#1|number one|market leader|ranked|rating|rated|winner|guaranteed|unbeatable)\b/gi) || []).map((x) => x.toLowerCase()))];
  if (sup.length) add('warn', `Ranking or superlative wording (${sup.slice(0, 4).join(', ')}). WarihKarya publishes no ratings or rankings.`);
  if (body.trim() && !/^##\s+(sources|references)\b/im.test(body)) add('warn', 'No "## Sources" section. Every article should list where its facts come from.');
  if (body.trim() && bodyStats(body).words < 300) add('warn', 'Under 300 words. Very short pages rarely answer the reader\u2019s question.');
  if (f.verified_at) {
    const d = daysSince(f.verified_at, today);
    if (d < 0) add('warn', 'Verified date is in the future.'); else if (d > STALE_DAYS) add('warn', `Verified date is ${d} days old. Re-check the facts or update the date honestly.`);
  }
  if (String(f.seo_title ?? '').length > 60) add('warn', 'SEO title is over 60 characters and may be cut off in search results.');
  const dl = String(f.seo_description ?? '').length; if (dl && (dl < 120 || dl > 160)) add('warn', 'SEO description works best at 120\u2013160 characters.');
  return out;
}

// ---------- Import plans (pure: what an AI block would change) ----------
const clipTo = (v, max, key, warnings) => { if (v.length <= max) return v; warnings.push(`${LABEL[key]} was cut from ${v.length} to ${max} characters.`); return v.slice(0, max).trim(); };

/** ctx: { pillars, categories, industries, authors, tags, current: {title}, slugTouched, today } */
export function planArticleImport(p, ctx) {
  const m = p.fields; const patch = {}; const warnings = []; const filled = []; const mark = (k) => filled.push(LABEL[k]);
  if (m.title) { patch.title = clipTo(m.title, LIMITS.title, 'title', warnings); mark('title'); }
  if (m.slug) { const s = slugify(m.slug); if (s) { patch.slug = s; mark('slug'); } } else if (patch.title && !ctx.slugTouched) patch.slug = slugify(patch.title);
  const pick = (k, list, to, hint) => { if (!m[k]) return; const o = matchOption(m[k], list); if (o) { patch[to] = o.id; mark(k); } else warnings.push(`${LABEL[k]} \u201c${m[k]}\u201d was not found${hint}; left unchanged. Choose it manually.`); };
  pick('pillar', ctx.pillars, 'pillar', ' (use one of the four pillars)'); pick('category', ctx.categories, 'category_id', ' (create it under Taxonomy first)');
  pick('industry', ctx.industries, 'industry_id', ' (create it under Taxonomy first)'); pick('author', ctx.authors, 'author_id', ' (add it under Taxonomy \u2192 Authors)');
  if (m.summary) { patch.summary = clipTo(m.summary, LIMITS.summary, 'summary', warnings); mark('summary'); }
  if (m.body) {
    const r = normalizeBody(m.body, { title: patch.title ?? ctx.current?.title }); patch.body_md = clipTo(r.text, LIMITS.body, 'body', warnings); warnings.push(...r.warnings.map((w) => w.text)); mark('body');
  }
  let tags = null;
  if (m.tags) {
    const names = [...new Set(m.tags.split(',').map((t) => t.trim().slice(0, LIMITS.tag)).filter(Boolean))]; if (names.length > LIMITS.tags) warnings.push(`Tags are limited to ${LIMITS.tags}; ${names.length - LIMITS.tags} were dropped.`);
    const ids = []; const fresh = [];
    for (const n of names.slice(0, LIMITS.tags)) { const o = matchOption(n, ctx.tags || []); if (o) ids.push(o.id); else fresh.push(n); }
    tags = { ids: [...new Set(ids)], fresh }; mark('tags');
  }
  if (m.verified) { const d = normalizeDate(m.verified); if (d) { patch.verified_at = d; mark('verified'); if (d > (ctx.today || new Date().toISOString().slice(0, 10))) warnings.push('Verified date is in the future; check it.'); } else warnings.push(`Verified date \u201c${m.verified}\u201d is not a real YYYY-MM-DD date; left unchanged.`); }
  if (m.seo_title) {
    let t = m.seo_title; if (!/warihkarya/i.test(t)) { if (t.length + 13 <= LIMITS.seo_title) { t += ' | WarihKarya'; warnings.push('Added \u201c| WarihKarya\u201d to the SEO title (the site uses this field as the full page title).'); } else warnings.push('SEO title has no brand suffix and there is no room to add one. Shorten it so \u201c | WarihKarya\u201d fits.'); }
    patch.seo_title = clipTo(t, LIMITS.seo_title, 'seo_title', warnings); mark('seo_title');
  }
  if (m.seo_description) { patch.seo_description = clipTo(m.seo_description, LIMITS.seo_description, 'seo_description', warnings); mark('seo_description'); }
  return { patch, tags, warnings, filled, notes: m.notes || '', skipped: p.skipped.filter((k) => k !== 'notes').map((k) => LABEL[k]) };
}

function planSimple(p, spec) {
  const m = p.fields; const patch = {}; const warnings = []; const filled = [];
  for (const [k, [to, max, extra]] of Object.entries(spec)) {
    if (!m[k]) continue; let v = m[k];
    if (k === 'slug') { v = slugify(v); if (!v) continue; } else if (extra === 'url') { if (!/^https?:\/\/[^\s"'<>`\\]{3,300}$/.test(v)) { warnings.push(`${LABEL[k]} \u201c${v}\u201d is not an http(s) address; left unchanged.`); continue; } }
    else v = clipTo(v, max, k, warnings);
    patch[to] = v; filled.push(LABEL[k]);
  }
  return { patch, warnings, filled, notes: m.notes || '', skipped: p.skipped.filter((k) => k !== 'notes').map((k) => LABEL[k]) };
}
export const planVendorImport = (p) => planSimple(p, { name: ['name', LIMITS.vendor_name], slug: ['slug', LIMITS.slug], website: ['website_url', 300, 'url'], summary: ['summary', LIMITS.vendor_summary] });
export const planComparisonImport = (p) => planSimple(p, { title: ['title', LIMITS.title], slug: ['slug', LIMITS.slug], summary: ['summary', LIMITS.comparison_summary], methodology: ['methodology', LIMITS.methodology] });
export const planTaxonomyImport = (p) => planSimple(p, { name: ['name', LIMITS.name], slug: ['slug', LIMITS.slug], description: ['description', LIMITS.description] });
