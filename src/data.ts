export type Block = { heading: string; body: string };
export type Table = { caption: string; head: string[]; rows: string[][] };
export type Faq = { q: string; a: string };
export type PageData = {
  path: string;
  title: string;
  description: string;
  eyebrow: string;
  heading: string;
  intro: string;
  kind: 'home' | 'pillar' | 'topic' | 'industry' | 'tool' | 'policy' | 'checklist' | 'search';
  indexable: boolean;
  parent?: { label: string; path: string };
  tags?: string[];
  bullets?: string[];
  blocks?: Block[];
  table?: Table;
  faq?: Faq[];
};

/** Date of the latest editorial review of the framework pages (no auto-generated dates). */
export const LAST_REVIEWED = 'December 2026';
export const LAST_REVIEWED_ISO = '2026-12-02';

const evidenceNote = 'General editorial framework, not a test, ranking, or vendor recommendation. Verify sources and context before making a decision.';

const softwareTable: Table = {
  caption: 'Evaluation criteria for business software',
  head: ['Criterion', 'What to check', 'Evidence to request'],
  rows: [
    ['Workflow fit', 'Whether it supports the processes your team runs today.', 'Vendor documentation; a scripted demo using your own scenarios.'],
    ['Integrations & data portability', 'Connections to systems you already use and available export formats.', 'Integration docs, API reference, sample exports.'],
    ['Security & access control', 'Roles, audit trails, data location, and certifications the vendor claims.', 'Vendor security documentation and compliance reports they provide.'],
    ['Implementation & support', 'Onboarding effort, migration help, and service levels.', 'Implementation plan, support terms, customer references.'],
    ['Pricing model', 'Currency, billing basis, period, and what is excluded.', 'A written quotation or published price list, with the date checked.'],
  ],
};

const softwareFaq: Faq[] = [
  { q: 'Does WarihKarya rank or score software vendors?', a: 'Not yet. Vendor records will be published only after sources and verification dates are recorded. This page is an evaluation framework, not a ranking.' },
  { q: 'Where will pricing information come from?', a: 'No vendor prices are published here. When they are added, each price will show its currency, billing basis, period, source, verification date, and a note that prices can change.' },
  { q: 'Does this page contain affiliate links?', a: 'No. If commercial relationships are introduced, they will be disclosed next to the relevant content. See the affiliate disclosure for the policy.' },
];

const costFaq: Faq[] = [
  { q: 'Are the figures on this page market benchmarks?', a: 'No. This guide contains no price data. Use it to structure your own estimate with quotes you can verify.' },
  { q: 'Can I use the calculators without an account?', a: 'Yes. The ROI and TCO calculators run in your browser, need no login, and do not send the values you enter to a server.' },
  { q: 'Is this financial advice?', a: 'No. The formulas are deliberately simple and ignore tax, risk, the time value of money, and cash-flow timing.' },
];

const SOFTWARE: [string, string, string, string][] = [
  ['accounting', 'Accounting software', 'Accounting', 'Map the recording, approval, reconciliation, and reporting flows your team actually needs.'],
  ['crm', 'CRM software', 'CRM', 'Start from lead flow, follow-up ownership, data ownership, and the pipeline reporting you want support for.'],
  ['erp', 'ERP software', 'ERP', 'Define cross-functional processes, data dependencies, migration, and implementation phases before comparing systems.'],
  ['hris', 'HRIS software', 'HRIS', 'Settle HR processes, data access, payroll integration, and privacy needs before judging fit.'],
  ['project-management', 'Project management software', 'Project management', 'Map how teams plan work, manage capacity, and report progress.'],
];

export const PAGES: PageData[] = [
  {
    path: '/', title: 'WarihKarya — B2B Authority & Resource Portal',
    description: 'Business research, cost guides, source-based software evaluation frameworks, and practical tools to help teams make clearer operational decisions.',
    eyebrow: 'BUSINESS RESOURCE & INTELLIGENCE', heading: 'Make Better Business Decisions with Better Information.',
    intro: 'Software guides, cost analysis, evaluation frameworks, and practical tools that help companies decide with clearer assumptions.',
    kind: 'home', indexable: true,
  },
  {
    path: '/software-reviews/', title: 'Business Software Reviews & Evaluation Frameworks | WarihKarya',
    description: 'Evaluation frameworks for accounting, CRM, ERP, HRIS, and project management software, with no unsourced vendor claims.',
    eyebrow: 'SOFTWARE REVIEWS', heading: 'Evaluate software with criteria you can trace.',
    intro: 'Start from your needs, the evidence available, and the limits of each source. Vendor material is compared only after facts and verification dates are recorded.',
    kind: 'pillar', indexable: true, tags: ['software', 'vendor', 'evaluation', 'reviews', 'comparison'],
    bullets: ['Separate documented features from editorial opinion.', 'Compare against the same needs and team context.', 'Record the source, access date, and limits of the evaluation.'],
    blocks: [
      { heading: 'Categories in scope', body: 'Accounting, CRM, ERP, HRIS, and project management are the first areas of the portal. This page does not state that any specific product has been tested or ranked.' },
      { heading: 'Standards before a review is published', body: 'Important claims need sources that can be checked. Pricing needs a currency, billing basis, verification date, source, and a note that prices can change.' },
    ],
  },
  ...SOFTWARE.map(([slug, title, label, intro]) => ({
    path: `/software-reviews/${slug}/`, title: `${title}: Evaluation Framework | WarihKarya`,
    description: `A framework for evaluating ${title.toLowerCase()} needs. No scores or vendor claims without a source and verification date.`,
    eyebrow: 'SOFTWARE CATEGORY', heading: `What should you assess when choosing ${/^[A-Z]{2,}$/.test(label) ? label : label.toLowerCase()} software?`, intro,
    kind: 'topic' as const, indexable: true, parent: { label: 'Software Reviews', path: '/software-reviews/' },
    tags: ['software', 'procurement', label.toLowerCase(), 'comparison'],
    bullets: ['Document your needs and current process.', 'Set must-have criteria, preferences, and constraints.', 'Ask for primary sources on features, integrations, support, and pricing.', 'Record what was not tested or not yet verified.'],
    blocks: [
      { heading: 'Evidence you need', body: evidenceNote },
      { heading: 'Pricing information', body: 'No vendor prices are published on this page. A price record is shown only with its currency, billing basis, period, source, verification date, and a note that prices can change.' },
      { heading: 'Next step', body: 'Use this framework to write an internal evaluation brief. Do not treat this category page as a ranking or product recommendation.' },
    ],
    table: softwareTable, faq: softwareFaq,
  } as PageData)),
  {
    path: '/cost-guides/', title: 'Business & Software Cost Guides | WarihKarya',
    description: 'Understand implementation, operating, ROI, and TCO cost components with open assumptions you can adjust.',
    eyebrow: 'COST GUIDES', heading: 'See the whole cost, not just the number in the quote.',
    intro: 'A framework for grouping one-time and recurring costs, stating assumptions explicitly, and judging time horizons consistently.',
    kind: 'pillar', indexable: true, tags: ['cost', 'TCO', 'ROI', 'budget'],
    bullets: ['Separate one-time costs from recurring costs.', 'State the period, currency, and assumptions used.', 'Test several scenarios without presenting them as vendor prices.'],
    blocks: [{ heading: 'Three viewpoints', body: 'The implementation guide covers upfront cost and process change; the operating cost guide organizes recurring spend; ROI and TCO help compare horizons and assumed benefits.' }],
  },
  {
    path: '/cost-guides/software-implementation-cost/', title: 'Software Implementation Cost Guide | WarihKarya',
    description: 'A component checklist for mapping business software implementation costs without assuming one universal figure.',
    eyebrow: 'COST GUIDE', heading: 'Map software implementation costs before the project starts.',
    intro: 'Project cost depends on scope, system condition, data migration, and organizational process. Use this list to build a transparent estimate, not as a price benchmark.',
    kind: 'topic', indexable: true, parent: { label: 'Cost Guides', path: '/cost-guides/' }, tags: ['implementation', 'cost', 'software', 'TCO'],
    bullets: ['Initial licenses or subscription during implementation.', 'Configuration, integration, and data migration.', 'Training, change management, and launch support.', 'A risk contingency recorded as an assumption, not a fixed cost.'],
    blocks: [
      { heading: 'How to build the estimate', body: 'Write down quantity, unit, assumption owner, quote source, and the date you obtained it. Keep one-time costs separate from monthly or annual costs.' },
      { heading: 'Limits', body: 'This list is an internal framework. It states no market cost and does not replace a quotation that fits your organization.' },
    ],
    table: {
      caption: 'Implementation cost components',
      head: ['Cost component', 'Type', 'What to record'],
      rows: [
        ['Licenses or subscription during rollout', 'Recurring', 'Seats, billing period, currency.'],
        ['Configuration, integration, data migration', 'One-time', 'Scope, quantity, unit cost, quote source.'],
        ['Training and change management', 'One-time', 'Hours, audience size, delivery format.'],
        ['Support and maintenance', 'Recurring', 'Service level and renewal terms.'],
        ['Contingency', 'Assumption', 'The percentage and the reason for it.'],
      ],
    },
    faq: costFaq,
  },
  {
    path: '/cost-guides/operational-cost/', title: 'Business Operating Cost Guide | WarihKarya',
    description: 'A framework for grouping recurring costs, maintenance, support, and the cost of operational change.',
    eyebrow: 'COST GUIDE', heading: 'Group operating costs using consistent units.',
    intro: 'Comparisons are more useful when recurring cost, capacity, period, and scope of service are read together.',
    kind: 'topic', indexable: true, parent: { label: 'Cost Guides', path: '/cost-guides/' }, tags: ['operations', 'TCO', 'cost'],
    bullets: ['Subscriptions, licenses, or usage-based fees.', 'Support, maintenance, updates, and administration.', 'Integration upkeep or recurring internal labor.', 'A consistent period and currency basis.'],
    blocks: [
      { heading: 'Check for changes in scale', body: 'Mark costs per user, per location, or per volume separately. If volume changes, recalculate the scenario and show the range as an assumption.' },
      { heading: 'Limits', body: 'This guide contains no rate figures. Enter only data from sources you can verify and that are still current.' },
    ],
    table: {
      caption: 'Operating cost components',
      head: ['Cost component', 'Type', 'What to record'],
      rows: [
        ['Subscriptions or usage-based fees', 'Recurring', 'Billing unit and volume assumption.'],
        ['Support, maintenance, updates', 'Recurring', 'Service level, renewal terms.'],
        ['Internal labor to run the system', 'Recurring', 'Hours, loaded rate, owner.'],
        ['Integration upkeep', 'Recurring', 'Systems connected, who maintains them.'],
        ['Scale-sensitive costs', 'Variable', 'Per user, location, or volume.'],
      ],
    },
    faq: costFaq,
  },
  {
    path: '/cost-guides/roi-guides/', title: 'Business ROI Formula Guide | WarihKarya',
    description: 'Understand the ROI formula, net benefit, payback period, and assumptions before relying on a business estimate.',
    eyebrow: 'COST GUIDE', heading: 'Explain your assumptions before quoting an ROI figure.',
    intro: 'ROI is not a forecast. The result follows the cost, benefit, and horizon you enter, so assumptions need to be visible and tested.',
    kind: 'topic', indexable: true, parent: { label: 'Cost Guides', path: '/cost-guides/' }, tags: ['ROI', 'benefit', 'cost', 'payback'],
    bullets: ['Net benefit = total benefit − total cost.', 'ROI = net benefit ÷ total cost × 100%, when total cost is above zero.', 'Simple payback = upfront cost ÷ monthly net benefit, when monthly net benefit is positive.'],
    blocks: [
      { heading: 'Use the calculator', body: 'The WarihKarya ROI calculator runs on your device. Try different scenarios and review the inputs with the people who own each assumption.' },
      { heading: 'Limits of the formula', body: 'This simple formula ignores the time value of money, tax, risk, changing cash flows, and causal attribution. Do not read it as financial advice.' },
    ],
    table: {
      caption: 'ROI formulas used by the WarihKarya calculator',
      head: ['Measure', 'Formula', 'Condition'],
      rows: [
        ['Net benefit', 'Total benefit − total cost', 'Benefit and cost over the same period.'],
        ['ROI', 'Net benefit ÷ total cost × 100%', 'Total cost must be above zero.'],
        ['Simple payback', 'Upfront cost ÷ (monthly benefit − monthly recurring cost)', 'Only when the monthly difference is positive.'],
      ],
    },
    faq: costFaq,
  },
  {
    path: '/templates-tools/', title: 'Business Calculators & Templates | WarihKarya',
    description: 'ROI, TCO, and project cost calculators, a vendor comparison tool, and a procurement checklist you can use without an account.',
    eyebrow: 'TEMPLATES & TOOLS', heading: 'Turn frameworks into steps your team can review.',
    intro: 'Public calculators and checklists help you organize assumptions. Results are estimates based on your input, not quotations, recommendations, or financial advice.',
    kind: 'pillar', indexable: true, tags: ['tools', 'calculator', 'procurement', 'templates', 'checklist'],
    bullets: ['ROI calculator: net benefit, ROI, and simple payback.', 'TCO calculator: upfront and recurring cost over a chosen horizon.', 'Project cost estimator: line items, contingency, and total budget.', 'Vendor comparison: weighted scoring with your own criteria and sources.', 'Procurement checklist: process questions you can print.'],
    blocks: [{ heading: 'Input privacy', body: 'The calculators compute in your browser and do not send the values you enter to a calculation API.' }],
  },
  {
    path: '/templates-tools/roi-calculator/', title: 'ROI Calculator | WarihKarya',
    description: 'Estimate net benefit, simple ROI, and payback from your cost and monthly benefit assumptions.',
    eyebrow: 'PUBLIC CALCULATOR', heading: 'Business ROI calculator',
    intro: 'Test investment and benefit assumptions over one horizon. Values are processed only in your browser.',
    kind: 'tool', indexable: true, parent: { label: 'Templates & Tools', path: '/templates-tools/' }, tags: ['ROI', 'calculator'],
  },
  {
    path: '/templates-tools/tco-calculator/', title: 'TCO Calculator | WarihKarya',
    description: 'Build total cost of ownership from implementation, training, licensing, support, and duration.',
    eyebrow: 'PUBLIC CALCULATOR', heading: 'Business TCO calculator',
    intro: 'Separate upfront cost from recurring cost to see total cost over the same horizon.',
    kind: 'tool', indexable: true, parent: { label: 'Templates & Tools', path: '/templates-tools/' }, tags: ['TCO', 'calculator'],
  },
  {
    path: '/templates-tools/project-cost-estimator/', title: 'Project Cost Estimator | WarihKarya',
    description: 'Build a project budget from cost lines, quantities, unit costs, and a contingency percentage. Runs in your browser.',
    eyebrow: 'PUBLIC CALCULATOR', heading: 'Project cost estimator',
    intro: 'List cost components with quantity and unit cost, add a contingency, and see subtotal and total. Values are processed only in your browser.',
    kind: 'tool', indexable: true, parent: { label: 'Templates & Tools', path: '/templates-tools/' }, tags: ['project', 'cost', 'estimate', 'budget', 'calculator'],
  },
  {
    path: '/templates-tools/vendor-comparison/', title: 'Vendor Comparison Tool | WarihKarya',
    description: 'Compare 2 to 4 vendors side by side using your own weighted criteria, scores, and source notes. Runs in your browser.',
    eyebrow: 'PUBLIC TOOL', heading: 'Vendor comparison tool',
    intro: 'Weight your criteria, enter your own scores and source notes, and see a transparent weighted result. WarihKarya supplies no vendor scores.',
    kind: 'tool', indexable: true, parent: { label: 'Templates & Tools', path: '/templates-tools/' }, tags: ['vendor', 'comparison', 'procurement', 'scoring', 'tool'],
  },
  {
    path: '/templates-tools/procurement-checklist/', title: 'Software Procurement Checklist | WarihKarya',
    description: 'A local, printable checklist for organizing requirements, evidence, evaluation, risk, and software purchase decisions.',
    eyebrow: 'PROCUREMENT CHECKLIST', heading: 'Business software evaluation checklist',
    intro: 'Use these questions to tidy up your internal process. Checked items live only while this tab is open and are never sent to a server.',
    kind: 'checklist', indexable: true, parent: { label: 'Templates & Tools', path: '/templates-tools/' }, tags: ['procurement', 'checklist', 'template'],
  },
  {
    path: '/industries/', title: 'Business Resources by Industry | WarihKarya',
    description: 'Explore software evaluation and operations context for six business sectors.',
    eyebrow: 'INDUSTRIES', heading: 'Industry context changes the questions worth asking.',
    intro: 'Choose a sector to see the process, data, and implementation areas worth clarifying before you decide.',
    kind: 'pillar', indexable: true, tags: ['industry', 'operations'],
    blocks: [{ heading: 'How to use the directory', body: 'The topics below are starting prompts for your team. They are not verified sector analysis or product recommendations.' }],
  },
  ...([
    ['construction', 'Construction', 'Projects, estimating, safety, and field coordination.', ['Estimating flow and scope changes', 'Collaboration between office, field, and partners', 'Project documentation and work tracking']],
    ['manufacturing', 'Manufacturing', 'Production, inventory, quality, and capacity planning.', ['Production flow and work order records', 'Consistency of materials and inventory data', 'Quality measurement and follow-up']],
    ['logistics', 'Logistics', 'Fleet, warehouse, delivery, and supply chain coordination.', ['Status visibility for goods in motion', 'Capacity and fulfillment records', 'Integration with related operational systems']],
    ['retail', 'Retail', 'POS, commerce channels, stock, and store management.', ['Inventory sync across sales channels', 'Transaction handling and reconciliation', 'Reporting needs by store or channel']],
    ['hospitality', 'Hospitality', 'Reservations, guest service, and team scheduling.', ['Reservation and service flow', 'Availability and shift coordination', 'Guest information handled with access controls']],
    ['professional-services', 'Professional Services', 'Client projects, capacity, time tracking, and billing.', ['Team capacity planning', 'Time tracking and progress records', 'Linking projects to invoicing']],
  ] as [string, string, string, string[]][]).map(([slug, label, summary, topics]) => ({
    path: `/industries/${slug}/`, title: `${label}: Operational Framework | WarihKarya`,
    description: `Question areas for evaluating processes and software needs in the ${label.toLowerCase()} sector. A general framework, not a vendor recommendation.`,
    eyebrow: 'INDUSTRY RESOURCE', heading: `Operational questions for ${label.toLowerCase()}.`, intro: summary,
    kind: 'industry' as const, indexable: true, parent: { label: 'Industries', path: '/industries/' },
    tags: ['industry', slug, label.toLowerCase()], bullets: topics,
    blocks: [
      { heading: 'Before comparing tools', body: 'Map the current workflow, who is involved, the data used, system dependencies, and the limits of change. Treat this list as a starting point for internal discussion.' },
      { heading: 'Methodology note', body: evidenceNote },
    ],
  } as PageData)),
  {
    path: '/about/', title: 'About WarihKarya | B2B Authority & Resource Portal',
    description: 'About WarihKarya, an independent portal for better-informed business and operations decisions.',
    eyebrow: 'ABOUT', heading: 'Resources for better-informed decisions.',
    intro: 'WarihKarya is designed as a research and practical-tools portal for business owners and teams evaluating technology and operational processes.',
    kind: 'policy', indexable: true, tags: ['about'],
    blocks: [
      { heading: 'What we provide', body: 'Four focus areas: software reviews, cost guides, templates and tools, and industry context. Material should help readers understand criteria and assumptions, not just hand them claims.' },
      { heading: 'Preview status', body: 'The vendor review catalog and the full publishing workflow are not yet active in this preview. Nothing here states that a vendor has been tested.' },
    ],
  },
  {
    path: '/methodology/', title: 'Research Methodology | WarihKarya',
    description: 'How WarihKarya separates vendor information, verified facts, hands-on testing, and editorial judgment.',
    eyebrow: 'RESEARCH TRANSPARENCY', heading: 'A visible method makes information more useful.',
    intro: 'Every piece of research should say where its sources came from, how it was done, what its limits are, and when the information was checked.',
    kind: 'policy', indexable: true, tags: ['methodology', 'sources'],
    blocks: [
      { heading: 'Types of information', body: 'Vendor information is what the provider publishes. Verified facts link to sources that were checked. Hands-on observations may be written only if testing was actually done. Editorial judgment must be clearly labeled as analysis, not fact.' },
      { heading: 'Sources and dates', body: 'Record the source title, publisher, URL, access date, and context notes. Prices need a currency, billing basis, period, verification date, and a disclosure that they can change.' },
      { heading: 'Limits', body: 'If data is unavailable, say it has not been verified. Do not fill gaps with ratings, figures, or claims that were made up.' },
    ],
  },
  {
    path: '/editorial-policy/', title: 'Editorial Policy | WarihKarya',
    description: 'WarihKarya editorial standards for sources, claims, reviews, corrections, and disclosure in business content.',
    eyebrow: 'EDITORIAL POLICY', heading: 'Claims must be checkable; limitations must be visible.',
    intro: 'This policy sets the standard expected before vendor research or cost data is published.',
    kind: 'policy', indexable: true, tags: ['editorial', 'corrections'],
    blocks: [
      { heading: 'Evidence and review', body: 'Primary sources and vendor documentation are preferred for claims about features and policies. Figures and links are reviewed, and every important claim keeps an evidence trail.' },
      { heading: 'Separating fact from opinion', body: 'Vendor information, verified facts, hands-on test results, and editorial opinion are kept apart and labeled accordingly.' },
      { heading: 'Corrections and maintenance', body: 'Content that changes needs to be reviewed again. The updated date must reflect a real check, not an automatic timestamp.' },
    ],
  },
  {
    path: '/affiliate-disclosure/', title: 'Affiliate Disclosure | WarihKarya',
    description: 'WarihKarya policy on disclosing affiliate relationships and commissions.',
    eyebrow: 'DISCLOSURE', heading: 'Commercial relationships must not be hidden.',
    intro: 'Readers should know when a link or piece of content involves an affiliate relationship or compensation.',
    kind: 'policy', indexable: true, tags: ['affiliate', 'disclosure'],
    blocks: [
      { heading: 'Status of this preview', body: 'No affiliate links have been added to this preview. If commercial relationships are used later, a clear disclosure must appear next to the related content.' },
      { heading: 'Editorial independence', body: 'Compensation must never be presented as evidence of quality or as a test result. Claims still need sources and context.' },
    ],
  },
  {
    path: '/privacy-policy/', title: 'Privacy Policy | WarihKarya',
    description: 'WarihKarya preview privacy information, first-party visitor statistics, and how the public calculators process input.',
    eyebrow: 'PRIVACY', heading: 'Calculator input is processed on your device.',
    intro: 'This page describes how the preview behaves. It does not replace legal review before a public launch.',
    kind: 'policy', indexable: true, tags: ['privacy', 'data'],
    blocks: [
      { heading: 'Calculators', body: 'Values entered into the ROI and TCO calculators are computed in the browser and are not sent to a calculation endpoint in this preview. Do not enter confidential information you do not need to.' },
      { heading: 'Visitor statistics', body: "The site counts visits with its own first-party counter. When a public page loads, your browser tells this site's server the page path and the referring website. No cookie is set, nothing you type into the calculators is included, and visitors who send Do Not Track or Global Privacy Control are not counted. Your IP address and browser details are combined with a secret key into a daily code that is used only to avoid double counting and is deleted after 2 days. Only aggregate figures are kept, for up to 400 days: page views, estimated visitors and sessions, traffic source, device type, and country once enough visits exist." },
      { heading: 'Third-party fonts', body: 'This preview loads the Inter and Plus Jakarta Sans font families from Google Fonts through fonts.googleapis.com and fonts.gstatic.com. When your browser requests the font files, that provider may receive technical connection metadata such as your IP address and request details. Self-hosting the fonts before release would remove these requests.' },
      { heading: 'Hosting services', body: 'Hosting services may process technical request data to operate and secure the site. Processing details, retention, legal basis, and the operator contact must be confirmed before the site is published.' },
      { heading: 'Accounts and forms', body: 'This preview offers no signup, reader login, payments, or data-submission forms. The policy must be updated if new functions are added.' },
    ],
  },
  {
    path: '/contact/', title: 'Contact WarihKarya | Questions & Corrections',
    description: 'How to reach WarihKarya with editorial questions, corrections, and privacy requests.',
    eyebrow: 'CONTACT', heading: 'An official contact channel must be set before launch.',
    intro: 'This preview has no email address or submission form yet. Do not send sensitive data through links you have not verified.',
    kind: 'policy', indexable: true, tags: ['contact'],
    blocks: [
      { heading: 'Editorial questions and corrections', body: 'Before production, the site owner needs to configure a monitored contact address, a correction procedure, and a person responsible for privacy questions.' },
      { heading: 'Status', body: 'No form in this preview collects visitor data.' },
    ],
  },
  {
    path: '/search/', title: 'Search Business Resources | WarihKarya',
    description: 'Search WarihKarya software evaluation frameworks, cost guides, business calculators, checklists, and industry topics.',
    eyebrow: 'SEARCH', heading: 'Find guides that match your question.',
    intro: 'Search runs over the static page index available in this preview.',
    kind: 'search', indexable: false, tags: ['search'],
  },
];

export const ROUTES = PAGES.map(({ path, title }) => ({ path, title }));
export const normalizePath = (path: string) => {
  if (!path || path === '/') return '/';
  return `/${path.split('/').filter(Boolean).join('/')}/`;
};
export const pageFor = (path: string) => PAGES.find((page) => page.path === normalizePath(path));

export const INDUSTRIES = PAGES.filter((page) => page.kind === 'industry').map((page) => ({
  title: page.title.split(':')[0], path: page.path, description: page.intro,
}));

export const SOFTWARE_CATEGORIES = SOFTWARE.map(([slug, , label, blurb]) => ({ slug, label, blurb, path: `/software-reviews/${slug}/` }));

export const PILLARS = [
  { label: 'Software Reviews', path: '/software-reviews/', icon: 'software', detail: 'Evaluate accounting, CRM, ERP, HRIS, and project management software with open criteria.' },
  { label: 'Cost Guides', path: '/cost-guides/', icon: 'cost', detail: 'Understand cost components, ROI, and TCO through assumptions you can review.' },
  { label: 'Templates & Tools', path: '/templates-tools/', icon: 'tools', detail: 'Public calculators and checklists that move you from analysis to action.' },
  { label: 'Industries', path: '/industries/', icon: 'industries', detail: 'Find the operational questions that matter for your sector.' },
];

export const COST_GUIDES = [
  { label: 'Implementation cost', title: 'Software implementation cost guide', summary: 'Separate upfront cost, migration, training, and recurring spend.', path: '/cost-guides/software-implementation-cost/' },
  { label: 'Operating cost', title: 'Business operating cost guide', summary: 'Group recurring costs with consistent units, periods, and scope.', path: '/cost-guides/operational-cost/' },
  { label: 'ROI & TCO', title: 'Explain the assumptions behind an ROI estimate', summary: 'Calculate net benefit and simple payback with clear limits.', path: '/cost-guides/roi-guides/' },
];

export const TOOLS = [
  { label: 'Calculator', title: 'ROI calculator', summary: 'Net benefit, simple ROI, and payback from your assumptions.', path: '/templates-tools/roi-calculator/' },
  { label: 'Calculator', title: 'TCO calculator', summary: 'Upfront and recurring cost across a horizon you choose.', path: '/templates-tools/tco-calculator/' },
  { label: 'Calculator', title: 'Project cost estimator', summary: 'Line items, contingency, and a total project budget.', path: '/templates-tools/project-cost-estimator/' },
  { label: 'Tool', title: 'Vendor comparison', summary: 'Weighted side-by-side scoring using your own criteria.', path: '/templates-tools/vendor-comparison/' },
  { label: 'Checklist', title: 'Procurement checklist', summary: 'Review the evaluation process before a decision is made.', path: '/templates-tools/procurement-checklist/' },
];

export const AUDIENCES = ['Business Owners', 'Procurement', 'Operations', 'IT', 'Finance', 'Project Managers', 'SMEs & Startups'];

export const LATEST = [
  { label: 'Evaluation framework', title: 'Assess business software beyond feature lists', path: '/software-reviews/' },
  { label: 'Cost guide', title: 'Software implementation cost components', path: '/cost-guides/software-implementation-cost/' },
  { label: 'Cost guide', title: 'Explain the assumptions behind ROI estimates', path: '/cost-guides/roi-guides/' },
  { label: 'Checklist', title: 'Checklist before choosing software', path: '/templates-tools/procurement-checklist/' },
];

export const CHECKLIST_ITEMS = [
  { group: '1. Requirements', items: ['The problem and the outcome you want are written down.', 'Users, process owners, and approvers are identified.', 'Must-have criteria are separated from preferences.'] },
  { group: '2. Evidence and fit', items: ['Feature claims have a primary source or documentation you can review.', 'Integrations, data export, access, and limitations are confirmed.', 'Pricing records currency, basis, period, source, and verification date.'] },
  { group: '3. Cost and risk', items: ['Implementation cost and recurring cost are separated.', 'Migration, training, support, and maintenance needs are discussed.', 'Assumptions, risks, and unknowns are recorded.'] },
  { group: '4. Decision and follow-up', items: ['The comparison method and weights (if used) are documented.', 'Stakeholders have reviewed the conclusion and its limitations.', 'The decision owner, next step, and re-check date are set.'] },
];
