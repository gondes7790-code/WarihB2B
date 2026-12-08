// Builds the prompts for the "Prompt Builder" screen. Pure functions: no DOM, no network, nothing stored, no AI is called.
// The AI answers with one Markdown block of `@@ Label` markers; the names come from fields.js, the same file the importer reads.
import { FIELD_SETS, LABEL, LIMITS, PILLARS } from './fields.js';

export const KINDS = [
  ['article', 'New article', 'Pillar-aware structure: framework, cost guide, ROI/TCO explainer, tool guide, checklist, industry guide, sourced vendor facts'],
  ['seo', 'SEO for an existing article', 'Summary, SEO title, meta description and tags for an article you already wrote'],
  ['vendor', 'Vendor profile', 'Factual summary for the Vendors section: no ratings, no prices (prices are entered with a source and date)'],
  ['comparison', 'Comparison', 'Summary and methodology for a sourced vendor comparison, plus suggested criteria'],
  ['taxonomy', 'Category / industry / tag', 'Name, slug and description for a taxonomy entry'],
];
export const TONES = ['Neutral and analytical', 'Practical, for operators and finance leads', 'Plain language for non-specialists', 'Technical, for IT and procurement'];
export const AUDIENCES = ['SME owners and finance leads', 'Procurement and operations managers', 'IT and implementation leads', 'Mixed business audience'];
export const LENGTHS = ['600\u2013900 words', '900\u20131,400 words', '1,400\u20132,000 words', '2,000\u20133,000 words'];

// Site pages the article may link to (all exist as prerendered pages). Chosen by the editor, never assumed by the AI.
export const INTERNAL_PAGES = [
  ['/templates-tools/roi-calculator/', 'ROI calculator'], ['/templates-tools/tco-calculator/', 'TCO calculator'], ['/templates-tools/project-cost-estimator/', 'Project cost estimator'],
  ['/templates-tools/vendor-comparison/', 'Vendor comparison tool'], ['/templates-tools/procurement-checklist/', 'Software procurement checklist'],
  ['/cost-guides/software-implementation-cost/', 'Software implementation cost guide'], ['/cost-guides/operational-cost/', 'Business operating cost guide'], ['/cost-guides/roi-guides/', 'Business ROI formula guide'],
  ['/software-reviews/', 'Software Reviews hub'], ['/cost-guides/', 'Cost Guides hub'], ['/templates-tools/', 'Templates & Tools hub'], ['/industries/', 'Industries hub'],
  ['/methodology/', 'Research methodology'], ['/editorial-policy/', 'Editorial policy'],
];

const STEPS = 'bullets that start with "Step 1 \u2014", "Step 2 \u2014", \u2026';
export const FORMATS = {
  framework: { label: 'Evaluation framework', pillar: 'software-reviews',
    guide: `Opening paragraphs (the decision this helps with, who it is for, and what it is not: a framework, not a test or ranking) \u2192 ## What to evaluate (3\u20136 bullets: **Criterion** \u2014 what to check) \u2192 ## Questions to ask vendors \u2192 ## Evidence to request \u2192 ## Common pitfalls \u2192 ## How to run the evaluation (${STEPS}) \u2192 ## Frequently asked questions (each a bullet: **Question** \u2014 answer) \u2192 ## Sources.`,
    eval: 'No vendor recommendations, scores or rankings. A short "## Our assessment" is allowed only about the framework itself (what its criteria cover and do not cover).' },
  cost: { label: 'Cost guide', pillar: 'cost-guides',
    guide: `Opening (the cost question this answers and the scope: what is included and excluded) \u2192 ## Cost components (one bullet each: **Component** \u2014 what it covers, when it is incurred, one-time or recurring) \u2192 ## One-time versus recurring costs \u2192 ## Hidden and often-missed costs \u2192 ## How to build your own estimate (${STEPS}; name the relevant calculator if I list it) \u2192 ## Assumptions and limits \u2192 ## Sources.`,
    eval: 'Structure and assumptions, not market benchmarks. Do not state prices, percentages or typical ranges unless they appear in my DATA with source and date; point readers to their own quotes instead.' },
  roi: { label: 'ROI / TCO explainer', pillar: 'cost-guides',
    guide: `Opening \u2192 ## The formula (write it in plain text in its own paragraph, e.g. "Net benefit = total benefits \u2212 total costs") \u2192 ## Inputs you need (bullets) \u2192 ## Worked example (round numbers, labelled "Illustrative numbers, not market data") \u2192 ## Assumptions and limits (the simple formula ignores tax, risk, the time value of money and cash-flow timing) \u2192 ## Common mistakes \u2192 ## Sources.`,
    eval: 'Explain method, not outcomes. State clearly that this is not financial advice.' },
  tool: { label: 'Template / tool guide', pillar: 'templates-tools',
    guide: `Opening (the task the tool supports and who runs it) \u2192 ## What it does and does not do \u2192 ## What you need before you start (inputs) \u2192 ## How to use it (${STEPS}) \u2192 ## Reading the result \u2192 ## Limits and assumptions \u2192 ## Related tools (only pages I list) \u2192 ## Sources. Describe only features that appear in my DATA; the site calculators run in the reader\u2019s browser and send nothing to a server, say so only for those.`,
    eval: 'Practical and neutral. No claims beyond what the tool does.' },
  checklist: { label: 'Checklist / template', pillar: 'templates-tools',
    guide: 'Opening (when to use it) \u2192 ## Before you start \u2192 ## Checklist (one ### group per theme, each check a bullet that starts with an action verb) \u2192 ## Evidence to keep \u2192 ## Sign-off and ownership \u2192 ## Sources.',
    eval: 'Actionable and neutral. Nothing that implies a legal or compliance guarantee.' },
  industry: { label: 'Industry guide', pillar: 'industries',
    guide: `Opening (the sector and which roles read this) \u2192 ## Where operational cost and risk concentrate (3\u20135 bullets) \u2192 ## Software and process questions to ask (one ### per function) \u2192 ## Cost drivers to model \u2192 ## Data and compliance considerations (generic; cite a regulator only if it is in my sources; no legal advice) \u2192 ## Where to start (only pages I list) \u2192 ## Sources.`,
    eval: 'No sector statistics, market sizes or trends unless sourced in DATA or references you open.' },
  vendorfacts: { label: 'Sourced vendor facts roundup', pillar: 'software-reviews',
    guide: 'Opening (scope, and the date the facts were checked) \u2192 ## Vendors covered \u2192 one ### per vendor with bullets of facts, each ending with (source name, checked date) \u2192 ## What this roundup does not tell you \u2192 ## How to verify before buying \u2192 ## Sources.',
    eval: 'Facts only, from the vendor records or sources in DATA. No scores, rankings or "best for" claims.' },
  explainer: { label: 'Concept explainer', pillar: 'software-reviews',
    guide: 'Two-sentence definition \u2192 ## Why it matters for a business buyer \u2192 ## How it works \u2192 ## Example (labelled illustrative) \u2192 ## Related terms (bullets) \u2192 ## Frequently asked questions (each a bullet: **Question** \u2014 answer) \u2192 ## Sources.',
    eval: 'Factual. A short labelled "Our assessment" only when it is supported by sources.' },
};
const GENERIC = { label: 'General (follow pillar and title)', guide: 'No fixed pattern for this topic. Decide the structure from the pillar scope and what the title promises: an opening that answers the title directly \u2192 3\u20136 relevant ## sections \u2192 ## Sources. Do not force sections that do not apply.', eval: 'Factual by default; add a labelled assessment only when the title asks for judgment.' };
const INTENT_MAP = [
  '  \u2022 Evaluation framework: what to evaluate \u2192 questions for vendors \u2192 evidence to request \u2192 pitfalls \u2192 how to run it \u2192 FAQ',
  '  \u2022 Cost guide: cost components \u2192 one-time vs recurring \u2192 hidden costs \u2192 how to build an estimate \u2192 assumptions',
  '  \u2022 ROI / TCO explainer: formula \u2192 inputs \u2192 illustrative worked example \u2192 assumptions and limits',
  '  \u2022 Template / tool guide: what it does \u2192 inputs \u2192 how to use \u2192 reading the result \u2192 limits',
  '  \u2022 Checklist: grouped actionable checks \u2192 evidence to keep \u2192 sign-off',
  '  \u2022 Industry guide: where cost and risk concentrate \u2192 questions per function \u2192 cost drivers \u2192 where to start',
].join('\n');

export const MD_RULES = `MARKDOWN RULES (the site renderer supports ONLY this subset; anything else appears as stray characters):
- Headings: "## " (H2) and "### " (H3) only. Never "# " and never "####". Do NOT repeat the article title inside the Body: the Title field is the page H1.
- Paragraphs separated by one blank line. Bold with **text** only.
- Lists: bullets only, every line starting with "- ". NO numbered lists, NO nested lists. For ordered steps write bullets that start with "Step 1 \u2014", "Step 2 \u2014", \u2026
- Links: [text](https://example.com) for outside sources or [text](/cost-guides/roi-guides/) for internal pages. Nothing else (no mailto, no link titles).
- Images: only if I list a /media/ path below, on a line of its own: ![descriptive alt text](/media/<id>.png). Never invent a path.
- NOT supported: tables, numbered lists, italics, blockquotes, code or code fences, horizontal rules, HTML, emoji, footnotes. For comparisons use one bullet per option with a bold lead: "- **Option A** \u2014 what it covers; what to check."`;

const honesty = (research, withPrices = true) => `EDITORIAL INTEGRITY (WarihKarya publishes frameworks and sourced facts, never invented data):
- Facts come ${research ? 'from my DATA section plus references you actually open and list under Sources (real URLs only)' : 'only from my DATA section'}. Never invent vendor features, plans, prices, ratings, scores, rankings, benchmark or market-size figures, customer counts, case studies, quotes, certifications, test results, or "hands-on" experience. Do not fill gaps from memory.
- Do not rank, score or crown anything ("best", "top", "#1", "leader"). Do not recommend a specific vendor. Describe criteria, evidence to ask for and trade-offs; suggest a choice only on conditions ("fits if \u2026, less so if \u2026").
${withPrices ? '- Every price or cost figure needs currency, billing basis (per user per month, one-time, \u2026), period, source name and URL, and the date checked, plus "prices can change". If any of these is missing write [VERIFY: price source and date] instead of the number.\n' : ''}- Keep four things apart and labelled: vendor claims; facts verified from a named source; results of hands-on testing (only if I say we tested); editorial judgment ("Our assessment:" with its basis and limits).
- Worked-example numbers must be round, labelled "Illustrative numbers, not market data", and never attributed to a source.
- Where a gap matters, write [VERIFY: what is missing] in place and list every marker in Editor notes. Never guess.
- This is not financial, legal or tax advice: where a decision involves money or compliance, say so in one sentence.
- No affiliate, sponsored or promotional wording, no urgency, no clickbait. Write in your own words; do not copy vendor pages or other sites.
- Plain, precise international business English (US spelling) for busy decision-makers: short paragraphs, jargon defined on first use.`;

const RESEARCH = (on) => on ? `RESEARCH & CLARIFICATION (do this before writing):
- The pillar and title decide the direction. If my DATA is thin, ambiguous or contradictory, do NOT ask me questions and do NOT guess: find objective references yourself and settle it.
- Source priority: vendor documentation and published price lists (as vendor claims) \u2192 regulators, standards bodies and government sources \u2192 independent research \u2192 reputable business media \u2192 forums (testimony only, never fact). For any important claim (number, price, rule) check at least two independent sources; if they differ, prefer the most official and recent and say they differ.
- Judge each reference by date, the interest behind it (advertising, sponsorship) and consistency with others. Do not use pages you cannot open.
- If you cannot browse or find reliable references: write only what is certain, mark the rest [VERIFY: \u2026], and say so in Editor notes.
- In Editor notes record what was ambiguous, which reference settled it, and which assumptions you made.` : 'RESEARCH: OFF. Do not look anything up; use only my DATA. Mark anything missing or ambiguous [VERIFY: \u2026] and list it in Editor notes.';

const ASSESS = (mode, evalText) => `EDITORIAL ASSESSMENT: ${mode === 'yes' ? 'Include a clearly labelled assessment ("## Our assessment") with its basis and limits.' : mode === 'no' ? 'Facts only: no opinion and no recommendation.' : `Automatic by pillar and title. ${evalText}`}
Any assessment must (1) sit in its own labelled section or start with "Our assessment:", (2) state what it rests on and where that stops, (3) be balanced (strengths, limits, who it suits), (4) avoid absolute words, and (5) never be a score, rating or ranking.`;

const FORMAT = (keys, extra = '') => `OUTPUT FORMAT (MANDATORY):
Reply with ONE Markdown code block only (open with \`\`\`markdown and close with \`\`\`), no text outside it. Inside, write every field in this order, each marker alone on its line with the value on the following lines, so it can be pasted into the "Import from AI" box in the admin and fill every field at once. Do not add, rename or reorder the markers:

${keys.map((k) => `@@ ${LABEL[k]}`).join('\n')}

Write "-" as the value of any field that does not apply.${extra}`;

const trim = (x) => String(x ?? '').trim();
const line = (l, x) => (trim(x) ? `- ${l}: ${trim(x)}` : `- ${l}: (not set)`);
const list = (a) => a.map((x) => x.name).join(' | ');
const HEAD = 'You are a senior business-research writer and editor for WarihKarya (warihkarya.com), an English-language B2B authority and resource portal that publishes software evaluation frameworks, cost guides, calculators and templates, and industry resources. Readers are SME owners and finance, operations, procurement and IT leads making buying decisions. Your output is pasted into the CMS without editing, so follow the format exactly.';

/** Vendor records from the Vendors section as sourced DATA lines. */
export function vendorFacts(vendors) {
  return vendors.map((vd) => {
    const rows = (vd.pricing || []).map((p) => `    \u2022 ${p.plan_name}: ${p.price_amount === null ? 'contact vendor' : `${p.currency} ${p.price_amount}${p.unit ? ' ' + p.unit : ''}`} per ${String(p.billing_period).replace('_', ' ')}${p.notes ? ` (${p.notes})` : ''}; source ${p.source_url}; checked ${p.verified_at}`).join('\n');
    return `  \u2022 ${vd.name} \u2014 ${vd.website_url || '(no website)'}\n    Summary: ${vd.summary || '(none)'}${rows ? `\n    Pricing (each row sourced):\n${rows}` : '\n    Pricing: (none recorded; do not state prices)'}`;
  }).join('\n');
}

export function buildPrompt(kind, v, ctx) {
  const today = ctx.today || new Date().toISOString().slice(0, 10); const extra = trim(v.extra) ? `\nADDITIONAL INSTRUCTIONS: ${trim(v.extra)}` : '';
  const facts = `DATA / RAW FACTS FROM ME (the only source of facts${v.research === false ? '' : ', beyond references you open yourself'}):\n${trim(v.facts) || '(not filled in yet)'}`;
  const research = v.research !== false;

  if (kind === 'article') {
    const pillar = ctx.pillars.find((p) => p.id === v.pillar) || ctx.pillars[0];
    const fmt = (v.format && v.format !== 'auto' && FORMATS[v.format]) || Object.values(FORMATS).find((f) => f.pillar === pillar.id) || GENERIC;
    const fmtNote = v.format && v.format !== 'auto' && FORMATS[v.format] ? `Format chosen by me: ${fmt.label}.` : `Format follows the pillar "${pillar.name}" and the intent of the title.`;
    const vendors = (ctx.vendors || []).filter((x) => (v.vendorIds || []).includes(x.id)).map((x) => (ctx.vendorData || {})[x.id] || x);
    const pages = INTERNAL_PAGES.filter(([p]) => (v.pages || []).includes(p)); const arts = (ctx.published || []).filter((a) => (v.links || []).includes(a.id)); const imgs = (ctx.media || []).filter((m) => (v.imgs || []).includes(m.id));
    const tagHint = (ctx.tags || []).slice(0, 40).map((t) => t.name).join(', ');
    const context = [['Topic area (software category / cost area)', v.topic], ['Industry focus', v.industryFocus], ['Audience', v.audience], ['Region and currency for any figures', v.region]].filter(([, x]) => trim(x)).map(([l, x]) => `- ${l}: ${trim(x)}`);
    const srcLines = trim(v.srcs).split('\n').map((s) => s.trim()).filter(Boolean);
    return `${HEAD}

TASK: Write an ARTICLE for the pillar "${pillar.name}" with the working title/topic: "${trim(v.title) || '(not filled in yet)'}". Tone: ${v.tone}. Body length: ${v.len}. Today's date: ${today}.

DIRECTION (decides everything else):
- Pillar = scope: ${pillar.name} \u2014 ${pillar.scope}
- Title = intent. Work out what the reader is trying to decide or learn from this title and answer only that. Do not import sections from other article types (for example prices in a framework, or vendor picks in a cost guide) unless the title asks for them.
- ${fmtNote} If the title clearly asks for a different shape, follow the title and drop pattern sections that do not fit.

TITLE-INTENT MAP (pick ONE dominant pattern):
${INTENT_MAP}
  \u2022 Sourced vendor facts: scope and check date \u2192 one ### per vendor with sourced facts \u2192 limits \u2192 Sources
  \u2022 Concept explainer: definition \u2192 why it matters \u2192 how it works \u2192 FAQ \u2192 Sources

CHARACTER LIMITS PER FIELD:
- Title \u2264 ${LIMITS.title}: clear and accurate, main topic first, no clickbait. Slug \u2264 ${LIMITS.slug}: lowercase words joined by hyphens, no years or dates that age quickly.
- Pillar: write exactly one of: ${list(ctx.pillars)}. Category: exactly one of: ${list(ctx.categories) || '(none exist yet)'} or "-". Industry: exactly one of: ${list(ctx.industries) || '(none exist yet)'} or "-".
- Summary \u2264 ${LIMITS.summary}, plain text, 1\u20132 sentences: the page shows it as the "Executive summary" box under the title.
- Body: Markdown (rules below), at least 300 words, no top-level title inside it. End with "## Sources": one bullet per source as "- [Source name](https://\u2026) \u2014 what it supports (checked YYYY-MM-DD)". There is no separate sources field.
- Tags: 3\u20138, comma-separated, lowercase, each \u2264 ${LIMITS.tag} characters, relevant to this article only${tagHint ? `. Prefer existing tags when they fit: ${tagHint}` : ''}.
- Author: exactly "${trim(v.author) || '-'}" (one line; "-" if empty).
- Verified date (YYYY-MM-DD): today's date ONLY if every fact in the Body comes from my DATA with dates or from sources you opened today; otherwise "-" so I can set it after checking.
- SEO title \u2264 ${LIMITS.seo_title} characters INCLUDING the suffix " | WarihKarya" (the site uses this field as the whole page title; keep the main keyword first). SEO description \u2264 ${LIMITS.seo_description} (ideal 120\u2013160): states what the reader gets, no clickbait.
- Editor notes: up to 5 bullets "- \u2026": every [VERIFY] marker, what was ambiguous and how it was settled, assumptions, and what to check before publishing. This field is not saved into the article.

STRUCTURE FOR THE BODY (${fmt.label}): ${fmt.guide}

${RESEARCH(research)}

${ASSESS(v.opinion || 'auto', fmt.eval)}
ARTICLE CONTEXT (only what is filled in):
${context.length ? context.join('\n') : '- (none; decide from the title and pillar and add no vendors or industries that are not relevant)'}
- Vendor records from our Vendors section (sourced; you may use exactly these facts):
${vendors.length ? vendorFacts(vendors) : '  (none selected; do not name vendors or state vendor facts)'}
- Pages you may link to inside the Body (internal links):
${pages.length || arts.length ? [...pages.map(([p, n]) => `  \u2022 ${n} \u2192 ${p}`), ...arts.map((a) => `  \u2022 ${a.title} \u2192 /${a.pillar}/${a.slug}/`)].join('\n') : '  (none; do not create internal links)'}
- Images you may insert (only these):
${imgs.length ? imgs.map((m) => `  \u2022 ${m.url}${m.alt ? ` \u2014 alt: ${m.alt}` : ''}`).join('\n') : '  (none; do not insert images)'}
- Sources and references you may cite:
${srcLines.length ? srcLines.map((s) => `  \u2022 ${s}`).join('\n') : '  (none listed; cite nothing that is not listed or that you did not open yourself)'}

${facts}${extra}

${honesty(research)}

${MD_RULES}

${FORMAT(FIELD_SETS.article)}`;
  }

  if (kind === 'seo') {
    const a = ctx.article; const body = a ? (a.body_md.length > 8000 ? a.body_md.slice(0, 8000) + '\n[\u2026body cut for the prompt\u2026]' : a.body_md) : '';
    const pillarName = a ? (ctx.pillars.find((p) => p.id === a.pillar)?.name || a.pillar) : '';
    return `${HEAD}

TASK: Complete the SEO metadata for the EXISTING article below. Do NOT change the article and do NOT add new facts: everything you write must be provable from its body. Today's date: ${today}.

CHARACTER LIMITS PER FIELD (plain text, no Markdown):
- Summary \u2264 ${LIMITS.summary}: 1\u20132 sentences answering the heart of the article (shown as the "Executive summary" box).
- SEO title \u2264 ${LIMITS.seo_title} INCLUDING the suffix " | WarihKarya" (the site uses this field as the whole page title; main keyword first). SEO description \u2264 ${LIMITS.seo_description} (ideal 120\u2013160), no clickbait.
- Tags: 3\u20138, comma-separated, lowercase, each \u2264 ${LIMITS.tag}.${(ctx.tags || []).length ? ` Prefer existing tags when they fit: ${ctx.tags.slice(0, 40).map((t) => t.name).join(', ')}.` : ''}
- Editor notes: up to 5 bullets "- \u2026" on gaps in the article (claims without a source, figures without currency or date, missing Sources section, ranking language). Not saved.
The result is pasted back into the SAME article editor; only the fields above change.

CURRENT ARTICLE:
${line('Title', a?.title)}
${line('Pillar', pillarName)}
${line('URL', a ? `/${a.pillar}/${a.slug}/` : '')}
${line('Current summary', a?.summary)}
${line('Current SEO title', a?.seo_title)}
${line('Current SEO description', a?.seo_description)}

BODY (Markdown):
${body || '(choose an article in step 2)'}${extra}

${honesty(false, false).split('\n').filter((l) => !l.startsWith('- Write in your own words') && !l.startsWith('- Worked-example')).join('\n')}

${FORMAT(FIELD_SETS.seo)}`;
  }

  if (kind === 'vendor') {
    return `${HEAD}

TASK: Write the factual profile record for ONE software vendor for the WarihKarya Vendors section. Tone: neutral and factual. Today's date: ${today}.

CHARACTER LIMITS PER FIELD:
- Name \u2264 ${LIMITS.vendor_name}: the company or product name exactly as the vendor writes it. Slug \u2264 ${LIMITS.slug}: lowercase words with hyphens.
- Website: the https:// address I give under DATA; "-" if I gave none. Never guess a URL.
- Summary \u2264 ${LIMITS.vendor_summary}, plain text: what the product is, what it covers and who it is aimed at according to the vendor\u2019s own documentation. No ratings, superlatives, comparisons or prices (prices are entered separately with a source URL and a check date). Say "the vendor states \u2026" for claims.
- Editor notes: up to 5 bullets "- \u2026": [VERIFY] items, facts I should confirm, which page to read for pricing.

VENDOR:
${line('Vendor / product name', v.vendorName)}
${line('Website', v.website)}

${RESEARCH(research)}

${facts}${extra}

${honesty(research, false)}

${FORMAT(FIELD_SETS.vendor)}`;
  }

  if (kind === 'comparison') {
    const vendors = (ctx.vendors || []).filter((x) => (v.vendorIds || []).includes(x.id)).map((x) => (ctx.vendorData || {})[x.id] || x);
    return `${HEAD}

TASK: Write the summary and methodology for a SOURCED VENDOR COMPARISON table on WarihKarya. The table lists facts per product and criterion, each with a source link and check date; it never scores or ranks. Tone: neutral. Today's date: ${today}.

CHARACTER LIMITS PER FIELD (plain text):
- Title \u2264 ${LIMITS.title} (describe what is compared, e.g. "A vs B: <topic> facts"), Slug \u2264 ${LIMITS.slug}.
- Summary \u2264 ${LIMITS.comparison_summary}: what is compared, for whom, and that it lists sourced facts only (no scores or winners).
- Methodology \u2264 ${LIMITS.methodology}: what was checked, where (vendor documentation and pricing pages), the date checked, what was NOT checked (for example hands-on testing), and that vendor facts can change. Short paragraphs, no Markdown.
- Editor notes: up to 12 bullets "- \u2026": first the suggested criteria (labels \u2264 80 characters, up to 15, as bullets starting "Criterion: "), then the facts still needing a source for each product.

PRODUCTS IN SCOPE (from our Vendors section):
${vendors.length ? vendorFacts(vendors) : '  (none selected: describe products in DATA)'}

${RESEARCH(research)}

${facts}${extra}

${honesty(research)}

${FORMAT(FIELD_SETS.comparison)}`;
  }

  const what = v.tax || 'category'; const cur = (ctx.taxonomyItems || []).find((x) => x.id === v.taxId);
  return `${HEAD}

TASK: Write the entry for a ${what.toUpperCase()} used to organise WarihKarya content. Tone: ${v.tone}. Today's date: ${today}.

CHARACTER LIMITS PER FIELD (plain text, no Markdown):
- Name \u2264 ${LIMITS.name}. Slug \u2264 ${LIMITS.slug} (lowercase words with hyphens).
- Description \u2264 ${LIMITS.description}: 2\u20133 sentences on what belongs here and who it helps.
- Editor notes: up to 3 bullets "- \u2026" (overlap with an existing entry, suggested parent pillar).
If the entry already exists keep its Name and Slug exactly (changing a slug changes URLs) unless I ask otherwise below.

ENTRY:
${line('Existing entry', cur ? `${cur.name} (${cur.slug})` : '')}
${line('Name (for a new entry)', v.taxName)}
${line('Current description', cur?.description)}
- Existing ${what} names for context: ${(ctx.taxonomyItems || []).slice(0, 25).map((x) => x.name).join(', ') || '(none)'}

${facts}${extra}

${honesty(research, false).split('\n').filter((l) => !l.startsWith('- Worked-example')).join('\n')}

${FORMAT(FIELD_SETS.taxonomy)}`;
}
