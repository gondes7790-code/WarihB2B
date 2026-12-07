import { useEffect, useMemo, useRef, useState } from 'react';
import type * as React from 'react';
import { calculateProjectCost, calculateROI, calculateTCO, calculateVendorScores } from './calculations.js';
import {
  CHECKLIST_ITEMS, COST_GUIDES, INDUSTRIES, LAST_REVIEWED, LATEST, PAGES, PILLARS,
  SOFTWARE_CATEGORIES, TOOLS, normalizePath, pageFor, type PageData,
} from './data';
import './styles.css';
import './theme.css';

type AppProps = { pathname: string };

type LazyImgProps = { src: string; className?: string; width?: number; height?: number; eager?: boolean; draggable?: boolean };

function LazyImg({ src, className = '', width = 96, height = 80, eager = false, draggable }: LazyImgProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (img && !(img.complete && img.naturalWidth)) setPending(true);
  }, [src]);
  const done = () => setPending(false);
  return <img ref={ref} className={`${className}${pending ? ' sk-loading' : ''}`.trim()} src={src} width={width} height={height} alt=""
    aria-hidden="true" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={draggable} onLoad={done} onError={done} />;
}


const CURRENCIES = ['USD', 'EUR', 'GBP', 'SGD', 'AUD', 'IDR'] as const;
type Currency = typeof CURRENCIES[number];

const money = (value: number, currency: Currency) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency, maximumFractionDigits: 0,
}).format(Number.isFinite(value) ? value : 0);
const compact = (value: number) => new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
}).format(Number.isFinite(value) ? value : 0);
const slugify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Brand() {
  return <a className="brand" href="/" aria-label="WarihKarya, home">
    <svg className="brand-mark" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <path className="bm-a" d="M0 0H66C66 36 46 54 28 68V120H0Z" />
      <path className="bm-b" d="M38 120V74C56 62 76 40 76 0H120V120Z" />
    </svg>
    <span className="brand-word">WarihKarya<span className="brand-dot">.</span></span>
  </a>;
}

const wrapOffset = (index: number, pos: number, count: number) => (((index - pos + count / 2) % count) + count) % count - count / 2;

const pathCardStyle = (d: number): React.CSSProperties => {
  const a = Math.abs(d);
  return {
    transform: `translate3d(calc(var(--cw) * ${(d * 0.93).toFixed(4)}), 0, ${(-Math.min(a, 2) * 60).toFixed(1)}px) rotateY(${(d * 38).toFixed(2)}deg) scale(${(1 - Math.min(a, 2) * 0.1).toFixed(4)})`,
    opacity: a <= 1 ? 1 - a * 0.1 : Math.max(0, 0.9 - (a - 1) * 1.5),
    zIndex: 100 - Math.round(Math.min(a, 2) * 10),
    pointerEvents: a > 1.2 ? 'none' : 'auto',
  };
};

function PathCarousel() {
  const count = PILLARS.length;
  const stageRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(0);
  const frameRef = useRef(0);
  const drag = useRef({ on: false, moved: false, startX: 0, startPos: 0, lastX: 0, lastT: 0, velocity: 0 });
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  const apply = (pos: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.querySelectorAll<HTMLElement>('.path-card').forEach((card, i) => {
      const st = pathCardStyle(wrapOffset(i, pos, count));
      card.style.transform = String(st.transform);
      card.style.opacity = String(st.opacity);
      card.style.zIndex = String(st.zIndex);
      card.style.pointerEvents = String(st.pointerEvents);
    });
    const index = ((Math.round(pos) % count) + count) % count;
    if (index !== activeRef.current) { activeRef.current = index; setActive(index); }
  };

  const animateTo = (target: number) => {
    cancelAnimationFrame(frameRef.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { posRef.current = target; apply(target); return; }
    const step = () => {
      const diff = target - posRef.current;
      if (Math.abs(diff) < 0.002) { posRef.current = target; apply(target); return; }
      posRef.current += diff * 0.14;
      apply(posRef.current);
      frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  };

  const goTo = (index: number) => {
    const base = Math.round(posRef.current);
    let delta = (((index - base) % count) + count) % count;
    if (delta > count / 2) delta -= count;
    animateTo(base + delta);
  };
  const move = (dir: number) => animateTo(Math.round(posRef.current) + dir);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  useEffect(() => {
    const tabs = tabsRef.current;
    const button = tabs?.children[active] as HTMLElement | undefined;
    if (tabs && button) tabs.scrollTo({ left: button.offsetLeft - (tabs.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelAnimationFrame(frameRef.current);
    const d = drag.current;
    d.on = true; d.moved = false; d.startX = e.clientX; d.startPos = posRef.current; d.lastX = e.clientX; d.lastT = performance.now(); d.velocity = 0;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.on) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 8) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
    if (!d.moved) return;
    const card = e.currentTarget.querySelector<HTMLElement>('.path-card');
    const stepPx = (card?.offsetWidth || 400) * 0.93;
    const now = performance.now();
    d.velocity = -((e.clientX - d.lastX) / stepPx) / Math.max(1, now - d.lastT) * 1000;
    d.lastX = e.clientX; d.lastT = now;
    posRef.current = d.startPos - dx / stepPx;
    apply(posRef.current);
  };
  const onPointerUp = () => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    if (!d.moved) return;
    const projected = posRef.current + Math.max(-1.2, Math.min(1.2, d.velocity * 0.18));
    animateTo(Math.round(projected));
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
  };

  return <div className="path-carousel reveal">
    <div className="path-tabs-wrap">
      <div className="path-tabs" role="tablist" aria-label="Resource paths" ref={tabsRef}>
        {PILLARS.map((p, i) => <button type="button" role="tab" aria-selected={active === i} className={active === i ? 'is-active' : ''} key={p.path} onClick={() => goTo(i)}>
          <img src={`/illustrations/${p.icon}.svg`} width={20} height={17} alt="" aria-hidden="true" />{p.label}
        </button>)}
      </div>
    </div>
    <div className="path-stage" ref={stageRef} role="group" aria-roledescription="carousel" aria-label="Four resource paths" tabIndex={0}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}
      onClickCapture={(e) => { if (drag.current.moved) { e.preventDefault(); e.stopPropagation(); drag.current.moved = false; } }}>
      {PILLARS.map((p, i) => <a className={`path-card path-tone-${i}`} href={p.path} key={p.path} draggable={false}
        style={pathCardStyle(wrapOffset(i, 0, count))} tabIndex={active === i ? 0 : -1}
        onClick={(e) => { if (activeRef.current !== i) { e.preventDefault(); goTo(i); } }}>
        <span className="path-body">
          <span className="path-index">00{i + 1}</span>
          <h3>{p.label}</h3>
          <p>{p.detail}</p>
          <span className="path-cta">Explore <span aria-hidden="true">→</span></span>
        </span>
        <span className="path-visual" aria-hidden="true"><LazyImg src={`/illustrations/${p.icon}.svg`} eager={i === 0} draggable={false} /></span>
      </a>)}
    </div>
    <div className="path-controls">
      <button type="button" className="path-nav" aria-label="Previous path" onClick={() => move(-1)}>←</button>
      <span className="path-dots" aria-hidden="true">{PILLARS.map((p, i) => <i key={p.path} className={active === i ? 'is-active' : ''} />)}</span>
      <button type="button" className="path-nav" aria-label="Next path" onClick={() => move(1)}>→</button>
    </div>
  </div>;
}

const TOOL_ART = ['roi', 'tco', 'cost', 'vendor', 'checklist'];
const TOOL_POINTS: Record<string, string[]> = {
  '/templates-tools/roi-calculator/': ['Net benefit and simple ROI', 'Payback period', 'Printable result'],
  '/templates-tools/tco-calculator/': ['Upfront and recurring cost', 'Horizon you choose', 'Cost breakdown'],
  '/templates-tools/project-cost-estimator/': ['Your own line items', 'Contingency buffer', 'Total project budget'],
  '/templates-tools/vendor-comparison/': ['Your own criteria', 'Weighted scoring', 'Side-by-side ranking'],
  '/templates-tools/procurement-checklist/': ['Evaluation steps', 'Progress tracking', 'Review before deciding'],
};

function ToolStack() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const cards = Array.from(root.querySelectorAll<HTMLElement>('.stack-card'));
    const last: number[] = cards.map(() => -1);
    let tops: number[] = [];
    let heights: number[] = [];
    let frame = 0;
    let listening = false;
    const measure = () => {
      tops = cards.map((card) => parseFloat(getComputedStyle(card).top) || 0);
      heights = cards.map((card) => card.offsetHeight || 1);
    };
    const update = () => {
      frame = 0;
      const values = cards.map((_, i) => {
        const next = cards[i + 1];
        if (!next) return 0;
        const gap = next.getBoundingClientRect().top - tops[i];
        return Math.round((1 - Math.max(0, Math.min(1, gap / heights[i]))) * 100) / 100;
      });
      values.forEach((value, i) => {
        if (value !== last[i]) { last[i] = value; cards[i].style.setProperty('--p', String(value)); }
      });
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    const onResize = () => { measure(); onScroll(); };
    const listen = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) {
        measure(); update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize);
      } else {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
      }
    };
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'undefined') listen(true);
    else {
      observer = new IntersectionObserver((entries) => listen(entries.some((entry) => entry.isIntersecting)), { rootMargin: '200px 0px' });
      observer.observe(root);
    }
    return () => {
      if (observer) observer.disconnect();
      listen(false);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <div className="tool-stack" ref={rootRef}>
    {TOOLS.map((t, i) => <a className={`stack-card path-tone-${(i + 1) % 4}`} href={t.path} key={t.path} style={{ '--i': i } as React.CSSProperties}>
      <span className="stack-info">
        <span className="tool-label">{t.label}</span>
        <h3>{t.title}</h3>
        <p>{t.summary}</p>
        <span className="stack-points">{(TOOL_POINTS[t.path] || []).map((point) => <span key={point}>{point}</span>)}</span>
        <span className="tool-open">Open <span aria-hidden="true">→</span></span>
      </span>
      <span className="stack-art" aria-hidden="true">
        <span className="stack-index">00{i + 1}</span>
        <LazyImg src={`/illustrations/${TOOL_ART[i % TOOL_ART.length]}.svg`} />
      </span>
    </a>)}
  </div>;
}

function CustomIcon({ name, size = 48 }: { name: string; size?: number }) {
  return <LazyImg className={`custom-icon custom-icon-${name}`} src={`/illustrations/${name}.svg`} width={size} height={Math.round(size * 0.84)} />;
}

function SearchForm({ id, className = '', value, onChange }: { id: string; className?: string; value?: string; onChange?: (value: string) => void }) {
  return <form className={`search-form ${className}`} action="/search/" method="get" role="search">
    <label className="sr-only" htmlFor={id}>Search business resources</label>
    <span className="search-icon" aria-hidden="true">⌕</span>
    <input id={id} name="q" type="search" placeholder="Search software, cost guides, or business tools..." value={value} onChange={onChange ? (event) => onChange(event.currentTarget.value) : undefined} />
    <button type="submit">Search</button>
  </form>;
}

const NAV = [
  { label: 'Software Reviews', path: '/software-reviews/' },
  { label: 'Cost Guides', path: '/cost-guides/' },
  { label: 'Templates & Tools', path: '/templates-tools/' },
  { label: 'Industries', path: '/industries/' },
];

const MORE_LINKS = [
  { label: 'Search', path: '/search/' },
  { label: 'Methodology', path: '/methodology/' },
  { label: 'Editorial Policy', path: '/editorial-policy/' },
  { label: 'Affiliate Disclosure', path: '/affiliate-disclosure/' },
  { label: 'About', path: '/about/' },
  { label: 'Contact', path: '/contact/' },
];

function Header() {
  return <>
    <a className="skip-link" href="#main">Skip to main content</a>
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <a className="header-search" href="/search/" aria-label="Search"><span aria-hidden="true">⌕</span><span>Search</span></a>
      </div>
    </header>
  </>;
}

type NavTone = 'light' | 'dark' | 'blue';

// Tone of the page behind a point: an explicit data-nav-tone on a section wins,
// otherwise it is read from the background colour of the element stack under the point.
function toneAt(x: number, y: number, skip: Element | null): NavTone | null {
  const parse = (css: string) => (css.match(/rgba?\([^)]*\)/g) || []).map((c) => {
    const n = c.replace(/rgba?\(|\)/g, '').split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: n[0], g: n[1], b: n[2], a: n.length > 3 ? n[3] : 1 };
  }).filter((c) => c.a > 0.5);
  const classify = (cs: { r: number; g: number; b: number }[]): NavTone => {
    const r = cs.reduce((t, c) => t + c.r, 0) / cs.length;
    const g = cs.reduce((t, c) => t + c.g, 0) / cs.length;
    const b = cs.reduce((t, c) => t + c.b, 0) / cs.length;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum < 0.3) return 'dark';
    if (b - r > 60 && b > 140 && lum < 0.78) return 'blue';
    return 'light';
  };
  for (const el of document.elementsFromPoint(x, y)) {
    if (skip && skip.contains(el)) continue;
    const forced = el.closest('[data-nav-tone]')?.getAttribute('data-nav-tone');
    if (forced === 'light' || forced === 'dark' || forced === 'blue') return forced;
    const st = getComputedStyle(el);
    const colors = parse(st.backgroundColor);
    if (colors.length) return classify(colors);
    const grad = parse(st.backgroundImage);
    if (grad.length) return classify(grad);
  }
  return null;
}

function FloatNav() {
  const [more, setMore] = useState(false);
  const [tone, setTone] = useState<NavTone>('light');
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let frame = 0;
    const sample = () => {
      frame = 0;
      const nav = navRef.current;
      if (!nav) return;
      const box = nav.getBoundingClientRect();
      const t = toneAt(box.left + box.width / 2, box.top + box.height / 2, nav);
      if (t) setTone(t);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sample); };
    sample();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const timer = window.setInterval(() => { if (!document.hidden) schedule(); }, 1500);
    return () => {
      cancelAnimationFrame(frame); clearInterval(timer);
      window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule);
    };
  }, []);
  useEffect(() => {
    if (!more) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMore(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [more]);
  return <nav className="float-nav" data-tone={tone} ref={navRef} aria-label="Main navigation">
    {more && <div className="float-more" id="float-more">{MORE_LINKS.map((item) => <a key={item.path} href={item.path}>{item.label}</a>)}</div>}
    <div className="float-pill">
      <a href="/software-reviews/">Software</a>
      <a href="/cost-guides/">Costs</a>
      <a className="float-cta" href="/templates-tools/">Tools <span aria-hidden="true">→</span></a>
      <a href="/industries/">Industries</a>
      <button type="button" aria-expanded={more} aria-controls="float-more" onClick={() => setMore((open) => !open)}>More</button>
    </div>
  </nav>;
}

function Footer() {
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-about"><Brand /><p>Independent business research and practical tools for teams that want to decide with clearer information.</p></div>
      <div className="footer-column"><b>Explore</b>{NAV.map((item) => <a key={item.path} href={item.path}>{item.label}</a>)}</div>
      <div className="footer-column"><b>Method</b><a href="/methodology/">Methodology</a><a href="/editorial-policy/">Editorial Policy</a><a href="/affiliate-disclosure/">Affiliate Disclosure</a></div>
      <div className="footer-column"><b>About</b><a href="/about/">About</a><a href="/privacy-policy/">Privacy Policy</a><a href="/contact/">Contact</a></div>
    </div>
    <div className="footer-bottom"><span>© WarihKarya · B2B Authority &amp; Resource Portal</span><span>Editorial preview · Vendor content not yet published</span></div>
    <div className="footer-wordmark" aria-hidden="true">warihkarya</div>
  </footer>;
}

function Layout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
    if (!('IntersectionObserver' in window)) { elements.forEach((el) => el.classList.add('is-visible')); return; }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); } }), { threshold: 0.08, rootMargin: '0px 0px -7% 0px' });
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return <><Header /><main id="main">{children}</main><Footer /><FloatNav /></>;
}

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <div className={`eyebrow ${light ? 'eyebrow-light' : ''}`}>{children}</div>;
}

function ArrowLink({ href, children, className = '' }: { href: string; children: React.ReactNode; className?: string }) {
  return <a className={`arrow-link ${className}`} href={href}>{children}<span aria-hidden="true">→</span></a>;
}

function SectionHead({ eyebrow, title, text, action }: { eyebrow: string; title: string; text?: string; action?: React.ReactNode }) {
  return <div className="section-heading reveal"><div><Eyebrow>{eyebrow}</Eyebrow><h2>{title}</h2></div>{text && <p>{text}</p>}{action}</div>;
}

const HOME_FAQ = [
  { q: 'Does WarihKarya rank or score software vendors?', a: 'Not yet. Vendor records are published only after sources and verification dates are recorded. Until then, each category page is an evaluation framework.' },
  { q: 'Do the calculators send my numbers anywhere?', a: 'No. The ROI, TCO and project cost calculators run in your browser, need no login, and send nothing to a server.' },
  { q: 'Is any pricing published here?', a: 'No vendor prices are published without a currency, billing basis, period, source and verification date. Right now there are none.' },
  { q: 'Is this financial advice?', a: 'No. The formulas are deliberately simple and ignore tax, risk, the time value of money and cash-flow timing.' },
];

function HomePage() {
  const stats = [
    { n: String(PILLARS.length), t: 'Content pillars', d: 'Software, cost, tools and industry guidance.' },
    { n: String(INDUSTRIES.length), t: 'Industry pages', d: 'Operational questions for each sector.' },
    { n: String(TOOLS.length), t: 'Free tools', d: 'Calculators and checklists, no login.' },
    { n: '0', t: 'Unsourced prices', d: 'Every figure needs a source and a date.' },
  ];
  return <>
    <section className="home-hero container">
      <span className="chip">Business resource &amp; intelligence</span>
      <h1>Make better business decisions <span className="hl">with better information.</span></h1>
      <p className="home-lead">Software guides, cost analysis and practical tools for teams that want to decide with clarity.</p>
      <SearchForm id="query-hero" className="hero-search" />
      <div className="hero-actions">
        <a className="button-primary" href="/templates-tools/">Explore resources <span aria-hidden="true">→</span></a>
        <a className="button-secondary" href="/templates-tools/roi-calculator/">ROI calculator</a>
      </div>
    </section>

    <section className="container stat-grid" aria-label="At a glance">
      {stats.map((st, i) => <div className={`stat-card tone-${i}`} key={st.t} style={{ ['--stat-art' as string]: `url(/illustrations/${['pillars', 'industries', 'tools', 'prices'][i % 4]}.svg)` }}>
        <span className="stat-tag">00{i + 1}</span>
        <b className="stat-num">{st.n}</b>
        <span className="stat-title">{st.t}</span>
        <small>{st.d}</small>
      </div>)}
    </section>

    <section className="home-section container" id="resource-paths">
      <SectionHead eyebrow="Four paths" title="Start from the question you are facing." />
      <PathCarousel />
    </section>

    <section className="home-section container">
      <SectionHead eyebrow="By industry" title="The right questions depend on how you work." action={<ArrowLink href="/industries/">All industries</ArrowLink>} />
      <div className="ind-grid">{INDUSTRIES.map((i, n) => <a className={`ind-card tone-${n} reveal`} href={i.path} key={i.path} style={{ ['--ind-art' as string]: `url(/illustrations/${slugify(i.title)}.svg)` }}>
        <LazyImg src={`/illustrations/${slugify(i.title)}.svg`} width={72} height={60} />
        <h3>{i.title}</h3>
      </a>)}</div>
    </section>

    <section className="dark-band"><div className="container">
      <SectionHead eyebrow="Free tools" title="Test your assumptions. Keep your data private." text="Calculators run in your browser. See the formula, change the horizon, print the result." />
      <ToolStack />
    </div></section>

    <section className="home-section container method-min">
      <div className="reveal"><Eyebrow>Methodology</Eyebrow><h2>Know what we know, and what we do not yet.</h2>
        <p>We separate vendor-published information, verified facts, hands-on observation and editorial judgment.</p>
        <ArrowLink href="/methodology/">Read our methodology</ArrowLink></div>
      <ol className="method-rows reveal"><li><b>01</b>Traceable sources</li><li><b>02</b>Stated assumptions</li><li><b>03</b>Visible limits of evaluation</li><li><b>04</b>Clear disclosure</li></ol>
    </section>

    <section className="home-section container">
      <SectionHead eyebrow="Latest" title="Frameworks and guides" />
      <ul className="latest-min">{LATEST.map((l) => <li className="reveal" key={l.path}><a href={l.path}><span className="latest-label">{l.label}</span><span className="latest-title">{l.title}</span><span aria-hidden="true">→</span></a></li>)}</ul>
    </section>

    <section className="home-section container faq-min">
      <SectionHead eyebrow="Common questions" title="Frequently asked questions" />
      <div className="faq-list">{HOME_FAQ.map((f) => <details className="faq-card" key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>
    </section>

    <section className="container cta-wrap">
      <div className="cta-card reveal">
        <h2>Ready to test your assumptions?</h2>
        <p>Open a calculator, write down your numbers, and see the formula behind every result.</p>
        <div className="hero-actions"><a className="button-dark" href="/templates-tools/">Open business tools <span aria-hidden="true">→</span></a><a className="button-ghost" href="/cost-guides/">Read cost guides</a></div>
      </div>
    </section>
  </>;
}

function Breadcrumbs({ page }: { page: PageData }) {
  return <nav className="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a>
    {page.parent && <><span aria-hidden="true">/</span><a href={page.parent.path}>{page.parent.label}</a></>}
    <span aria-hidden="true">/</span><span aria-current="page">{page.parent ? page.heading : page.eyebrow}</span></nav>;
}

function HeadingHl({ text }: { text: string }) {
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return <>{text}</>;
  const n = Math.min(4, Math.max(2, Math.ceil(words.length / 3)));
  return <>{words.slice(0, -n).join(' ')} <span className="hl">{words.slice(-n).join(' ')}</span></>;
}

function PageIntro({ page, compact: isCompact = false }: { page: PageData; compact?: boolean }) {
  return <section className="page-intro"><div className="container"><Breadcrumbs page={page} />
    <Eyebrow>{page.eyebrow}</Eyebrow><h1><HeadingHl text={page.heading} /></h1>
    {!isCompact && <p className="page-lead">{page.intro}</p>}
  </div></section>;
}

function PillarPage({ page }: { page: PageData }) {
  const isIndustries = page.path === '/industries/';
  return <>
    <PageIntro page={page} />
    <section className="container page-content">
      <div className="content-columns">
        <div>
          {page.bullets && <ul className="check-list">{page.bullets.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul>}
          {page.blocks && <div className="block-grid">{page.blocks.map((b) => <article key={b.heading}><h3>{b.heading}</h3><p>{b.body}</p></article>)}</div>}
        </div>
        <aside className="sidebar-card"><span className="sidebar-label">GETTING STARTED</span><b>Start from needs, not vendors.</b><p>Write down the process you want to improve, who is affected, and the implementation limits.</p><ArrowLink href="/templates-tools/procurement-checklist/">Open the procurement checklist</ArrowLink></aside>
      </div>
      {isIndustries && <div className="card-grid cols-3 spaced">{INDUSTRIES.map((i, n) => <a className="card industry-card" href={i.path} key={i.path}><span className="industry-art"><LazyImg src={`/illustrations/${slugify(i.title)}.svg`} /></span><span className="card-index">0{n + 1}</span><h3>{i.title}</h3><p>{i.description}</p></a>)}</div>}
      {page.path === '/templates-tools/' && <div className="card-grid cols-3 spaced">{TOOLS.map((t) => <a className="card" href={t.path} key={t.path}><span className="badge">{t.label}</span><h3>{t.title}</h3><p>{t.summary}</p><span className="arrow-link">Open<span aria-hidden="true">→</span></span></a>)}</div>}
      {page.path === '/software-reviews/' && <div className="card-grid cols-3 spaced">{SOFTWARE_CATEGORIES.map((c) => <a className="card" href={c.path} key={c.path}><span className="badge">{c.label}</span><h3>{c.label} framework</h3><p>{c.blurb}</p><span className="arrow-link">Read framework<span aria-hidden="true">→</span></span></a>)}</div>}
      {page.path === '/cost-guides/' && <div className="card-grid cols-3 spaced">{COST_GUIDES.map((g) => <a className="card" href={g.path} key={g.path}><span className="badge">{g.label}</span><h3>{g.title}</h3><p>{g.summary}</p><span className="arrow-link">Read guide<span aria-hidden="true">→</span></span></a>)}</div>}
    </section>
  </>;
}

function readingMinutes(page: PageData) {
  const text = [page.intro, ...(page.bullets || []), ...(page.blocks || []).map((b) => b.body), ...(page.faq || []).map((f) => f.a)].join(' ');
  return Math.max(2, Math.ceil(text.split(/\s+/).length / 200));
}

function TopicPage({ page }: { page: PageData }) {
  const toc: { id: string; label: string }[] = [{ id: 'summary', label: 'Executive summary' }];
  if (page.table) toc.push({ id: 'comparison', label: page.table.caption });
  if (page.bullets) toc.push({ id: 'checklist', label: 'What to confirm' });
  (page.blocks || []).forEach((b) => toc.push({ id: slugify(b.heading), label: b.heading }));
  toc.push({ id: 'methodology', label: 'Methodology' });
  if (page.faq) toc.push({ id: 'faq', label: 'FAQ' });
  const isSoftware = page.path.startsWith('/software-reviews/');
  return <>
    <section className="page-intro"><div className="container article-head">
      <Breadcrumbs page={page} />
      <h1><HeadingHl text={page.heading} /></h1>
      <p className="byline">WarihKarya Editorial Team · Reviewed {LAST_REVIEWED} · {readingMinutes(page)} min read</p>
    </div></section>
    <section className="container article-layout">
      <article className="article-content">
        <section id="summary" className="summary-box"><h2>Executive summary</h2><p>{page.intro}</p></section>
        <figure className="featured-figure" aria-label="Framework overview">
          <div className="flow"><span>Needs</span><i aria-hidden="true">→</i><span>Evidence</span><i aria-hidden="true">→</i><span>Decision</span></div>
          <figcaption>{isSoftware ? 'Evaluation framework: from needs to a documented decision.' : 'Cost framework: from assumptions to a reviewable estimate.'}</figcaption>
        </figure>
        {page.table && <section id="comparison"><h2>{page.table.caption}</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label={page.table.caption}><table>
            <thead><tr>{page.table.head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>{page.table.rows.map((r) => <tr key={r[0]}>{r.map((cell, i) => i === 0 ? <th scope="row" key={cell}>{cell}</th> : <td key={cell}>{cell}</td>)}</tr>)}</tbody>
          </table></div></section>}
        {page.bullets && <section id="checklist"><h2>What to confirm</h2><ul className="check-list">{page.bullets.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul></section>}
        {page.blocks?.map((b) => <section id={slugify(b.heading)} key={b.heading}><h2>{b.heading}</h2><p>{b.body}</p></section>)}
        <section id="methodology"><h2>Methodology</h2><p>This page is an editorial framework. It separates vendor-published information, verified facts, hands-on observations, and editorial judgment, and it does not claim any testing. Read the full <a href="/methodology/">research methodology</a> and <a href="/editorial-policy/">editorial policy</a>.</p></section>
        {page.faq && <section id="faq"><h2>Frequently asked questions</h2>{page.faq.map((f) => <details className="faq-item" key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</section>}
        <div className="article-disclosure"><b>Affiliate disclosure</b><p>This page contains no affiliate links and states no prices, rankings, or test results for specific products. See the <a href="/affiliate-disclosure/">affiliate disclosure</a>.</p></div>
      </article>
      <aside className="article-aside">
        <nav className="toc" aria-label="On this page"><span className="sidebar-label">ON THIS PAGE</span>{toc.map((t) => <a key={t.id} href={`#${t.id}`}>{t.label}</a>)}</nav>
        <div className="related-card"><span className="sidebar-label">RELATED RESOURCE</span><b>Calculate your software ROI</b><p>Test your own cost and benefit assumptions in your browser.</p><a className="button-primary" href="/templates-tools/roi-calculator/">Open ROI calculator</a></div>
      </aside>
    </section>
  </>;
}

function IndustryPage({ page }: { page: PageData }) {
  return <><PageIntro page={page} /><section className="container page-content">
    <h2 className="plain-h2">Which process should you look at first?</h2>
    <p className="section-description">Use these areas as discussion prompts. Match them to how your organization actually operates.</p>
    {page.bullets && <div className="card-grid cols-3">{page.bullets.map((bullet, i) => <article className="card" key={bullet}><span className="card-index">0{i + 1}</span><h3>{bullet}</h3><p>Write down the process owner, the information needed, and how success will be judged.</p></article>)}</div>}
    {page.blocks && <div className="block-grid spaced">{page.blocks.map((b) => <article key={b.heading}><h3>{b.heading}</h3><p>{b.body}</p></article>)}</div>}
    <div className="next-step"><h2>Combine your needs with an evaluation process.</h2><a className="button-primary" href="/templates-tools/procurement-checklist/">Open the procurement checklist</a></div>
  </section></>;
}

function PolicyPage({ page }: { page: PageData }) {
  return <><PageIntro page={page} /><section className="container policy-layout">
    <nav className="toc" aria-label="On this page"><span className="sidebar-label">ON THIS PAGE</span>{page.blocks?.map((b, i) => <a href={`#policy-${i}`} key={b.heading}>{b.heading}</a>)}</nav>
    <article className="policy-content">{page.blocks?.map((b, i) => <section id={`policy-${i}`} key={b.heading}><h2>{b.heading}</h2><p>{b.body}</p></section>)}
      <div className="article-disclosure"><b>Preview notice</b><p>This policy page is preview product material. Review it and add the owner, jurisdiction, and operating details that apply before publication.</p></div>
    </article>
  </section></>;
}

function Field({ label, help, value, onChange, prefix, min = 0, max = 1_000_000_000_000, step = 1000 }: { label: string; help?: string; value: number; onChange: (value: number) => void; prefix?: string; min?: number; max?: number; step?: number }) {
  const id = `f-${slugify(label)}`;
  return <div className="field"><label htmlFor={id}>{label}</label>{help && <small>{help}</small>}<div className="input-wrap">{prefix && <span>{prefix}</span>}<input id={id} type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(event.currentTarget.value === '' ? 0 : Number(event.currentTarget.value))} inputMode="decimal" /></div></div>;
}

function PeriodField({ label, value, suffix, max, onChange }: { label: string; value: number; suffix: string; max: number; onChange: (v: number) => void }) {
  const id = `f-${slugify(label)}`;
  return <div className="field"><label htmlFor={id}>{label}</label><small>Enter a whole number from 1 to {max}.</small><div className="input-wrap"><input id={id} type="number" min={1} max={max} step={1} value={value} onChange={(event) => onChange(event.currentTarget.value === '' ? 0 : Number(event.currentTarget.value))} inputMode="numeric" /><span>{suffix}</span></div></div>;
}

function CurrencySelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return <div className="field currency-field"><label htmlFor="f-currency">Display currency</label><small>Used for labels only; no conversion is applied.</small>
    <div className="input-wrap"><select id="f-currency" value={value} onChange={(e) => onChange(e.currentTarget.value as Currency)}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div></div>;
}

function CalculatorShell({ page, children, formula, example }: { page: PageData; children: React.ReactNode; formula: string; example: string }) {
  return <><PageIntro page={page} /><section className="container calculator-section"><div className="calculator-grid"><div>{children}</div>
    <aside className="calculator-aside">
      <div className="info-card"><span className="sidebar-label">FORMULA USED</span><p>{formula}</p></div>
      <div className="info-card"><span className="sidebar-label">WORKED EXAMPLE</span><p>{example}</p><small>Illustrative numbers to explain the formula; not a benchmark, forecast, or quotation.</small></div>
      <div className="privacy-chip">Calculations run in your browser.</div>
      <button type="button" className="button-secondary" onClick={() => window.print()}>Print summary</button>
    </aside></div>
    <p className="disclaimer">Results depend on your inputs and assumptions. These simple formulas ignore tax, risk, the time value of money, and changing cash flows. Not financial advice.</p>
  </section></>;
}

function ROICalculator({ page }: { page: PageData }) {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [upfront, setUpfront] = useState(0);
  const [benefit, setBenefit] = useState(0);
  const [recurring, setRecurring] = useState(0);
  const [months, setMonths] = useState(12);
  const r = calculateROI({ initialCost: upfront, monthlyBenefit: benefit, monthlyRecurring: recurring, months });
  return <CalculatorShell page={page}
    formula="Net benefit = (monthly benefit × months) − (upfront cost + recurring cost × months). Simple ROI = net benefit ÷ total cost × 100%. Payback = upfront cost ÷ (monthly benefit − recurring cost), only when that monthly difference is positive."
    example="Upfront cost 100,000; benefit 20,000 per month; recurring cost 5,000 per month; 12 months → net benefit 80,000, simple ROI 50%, payback 6.7 months.">
    <div className="calculator-title"><h2>Enter your investment assumptions.</h2><p>Use values someone can explain and source.</p></div>
    <div className="field-grid">
      <CurrencySelect value={currency} onChange={setCurrency} />
      <PeriodField label="Time horizon" value={months} suffix="months" max={120} onChange={setMonths} />
      <Field label="Upfront cost" help="One-time implementation or investment." value={upfront} onChange={setUpfront} prefix={currency} />
      <Field label="Benefit per month" help="Savings or benefit you assume." value={benefit} onChange={setBenefit} prefix={currency} />
      <Field label="Recurring cost per month" help="Subscription, support, or operations." value={recurring} onChange={setRecurring} prefix={currency} />
    </div>
    {!r.valid && <p className="form-error" role="alert">Check your input: money values must be 0 to 1 trillion; the horizon must be 1 to 120 months.</p>}
    <div className="results-panel" aria-live="polite">
      <div className="result-top"><span>ESTIMATED RESULT · {months} MONTHS</span><b>{r.valid ? money(r.net, currency) : 'Check input'}</b><small>Net benefit after costs</small></div>
      <div className="result-metrics">
        <div><span>Simple ROI</span><b>{r.valid ? (r.roi === null ? 'Cannot be calculated' : `${compact(r.roi)}%`) : '—'}</b></div>
        <div><span>Simple payback</span><b>{r.valid ? (r.payback === null ? 'Not reached' : `${compact(r.payback)} months`) : '—'}</b></div>
        <div><span>Total cost</span><b>{r.valid ? money(r.totalCost, currency) : '—'}</b></div>
      </div>
      <div className="result-foot">Figures are estimates from your input; not research results or guarantees.</div>
    </div>
  </CalculatorShell>;
}

function TCOCalculator({ page }: { page: PageData }) {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [implementation, setImplementation] = useState(0);
  const [training, setTraining] = useState(0);
  const [license, setLicense] = useState(0);
  const [seats, setSeats] = useState(1);
  const [support, setSupport] = useState(0);
  const [years, setYears] = useState(3);
  const r = calculateTCO({ implementation, training, licensePerSeat: license, seats, monthlySupport: support, years });
  return <CalculatorShell page={page}
    formula="Upfront cost = implementation + training. Recurring cost = (monthly license per user × users + monthly support) × (years × 12). Simple TCO = upfront cost + recurring cost."
    example="Implementation 50,000; training 10,000; license 500 per user per month for 10 users; support 1,000 per month; 3 years → upfront 60,000 + recurring 216,000 = TCO 276,000.">
    <div className="calculator-title"><h2>Map costs over your chosen period.</h2><p>Enter components with the same scope and currency basis.</p></div>
    <div className="field-grid">
      <CurrencySelect value={currency} onChange={setCurrency} />
      <PeriodField label="Time horizon" value={years} suffix="years" max={10} onChange={setYears} />
      <Field label="Implementation" help="One-time project cost." value={implementation} onChange={setImplementation} prefix={currency} />
      <Field label="Training" help="One-time training cost." value={training} onChange={setTraining} prefix={currency} />
      <Field label="License per user per month" value={license} onChange={setLicense} prefix={currency} step={10} />
      <PeriodField label="Number of users" value={seats} suffix="users" max={100000} onChange={setSeats} />
      <Field label="Support per month" help="Recurring support or maintenance." value={support} onChange={setSupport} prefix={currency} />
    </div>
    {!r.valid && <p className="form-error" role="alert">Check your input: costs 0 to 1 trillion, users 1 to 100,000, duration 1 to 10 years, and the projected total must stay within the safe calculation range.</p>}
    <div className="results-panel" aria-live="polite">
      <div className="result-top"><span>TOTAL COST OF OWNERSHIP · {years} YEARS</span><b>{r.valid ? money(r.total, currency) : 'Check input'}</b><small>Estimated total over the chosen horizon</small></div>
      <div className="tco-bar" role="img" aria-label="Share of upfront cost in total"><i style={{ width: `${r.valid && r.total > 0 ? (r.oneTime / r.total) * 100 : 0}%` }} /></div>
      <div className="result-metrics">
        <div><span>Upfront cost</span><b>{r.valid ? money(r.oneTime, currency) : '—'}</b></div>
        <div><span>Recurring cost</span><b>{r.valid ? money(r.recurring, currency) : '—'}</b></div>
        <div><span>Horizon</span><b>{r.valid ? `${r.months} months` : '—'}</b></div>
      </div>
      <div className="result-foot">Excludes any cost you did not enter. Review assumptions before comparing.</div>
    </div>
  </CalculatorShell>;
}

type CostRow = { id: number; label: string; unit: string; quantity: number; unitCost: number };

function ProjectCostEstimator({ page }: { page: PageData }) {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [rows, setRows] = useState<CostRow[]>([{ id: 1, label: 'Component 1', unit: 'unit', quantity: 1, unitCost: 0 }]);
  const [nextId, setNextId] = useState(2);
  const [contingency, setContingency] = useState(10);
  const update = (id: number, patch: Partial<CostRow>) => setRows((rs) => rs.map((r) => r.id === id ? { ...r, ...patch } : r));
  const r = calculateProjectCost({ items: rows.map(({ quantity, unitCost }) => ({ quantity, unitCost })), contingencyPct: contingency });
  const num = (v: string) => v === '' ? 0 : Number(v);
  return <CalculatorShell page={page}
    formula="Line total = quantity × unit cost. Subtotal = sum of line totals. Contingency = subtotal × contingency %. Total = subtotal + contingency. Every amount is rounded to 2 decimals."
    example="Line 1: 10 × 1,500 = 15,000. Line 2: 2.5 × 4,000 = 10,000. Subtotal 25,000; 10% contingency 2,500; total 27,500.">
    <div className="calculator-title"><h2>List the cost components.</h2><p>Use one unit per line (hours, licenses, months) and record where each unit cost came from.</p></div>
    <div className="field-grid"><CurrencySelect value={currency} onChange={setCurrency} />
      <div className="field"><label htmlFor="f-contingency">Contingency (%)</label><small>An assumption, not a fixed cost. 0 to 100.</small><div className="input-wrap"><input id="f-contingency" type="number" min={0} max={100} step={1} value={contingency} onChange={(e) => setContingency(num(e.currentTarget.value))} /><span>%</span></div></div></div>
    <div className="row-table" role="group" aria-label="Cost lines">{rows.map((row, i) => <div className="row-line" key={row.id}>
      <div className="field"><label htmlFor={`c-l-${row.id}`}>Component {i + 1}</label><div className="input-wrap"><input id={`c-l-${row.id}`} type="text" maxLength={80} value={row.label} onChange={(e) => update(row.id, { label: e.currentTarget.value })} /></div></div>
      <div className="field"><label htmlFor={`c-u-${row.id}`}>Unit</label><div className="input-wrap"><input id={`c-u-${row.id}`} type="text" maxLength={20} value={row.unit} onChange={(e) => update(row.id, { unit: e.currentTarget.value })} /></div></div>
      <div className="field"><label htmlFor={`c-q-${row.id}`}>Quantity</label><div className="input-wrap"><input id={`c-q-${row.id}`} type="number" min={0} step="any" value={row.quantity} onChange={(e) => update(row.id, { quantity: num(e.currentTarget.value) })} /></div></div>
      <div className="field"><label htmlFor={`c-c-${row.id}`}>Unit cost</label><div className="input-wrap"><span>{currency}</span><input id={`c-c-${row.id}`} type="number" min={0} step="any" value={row.unitCost} onChange={(e) => update(row.id, { unitCost: num(e.currentTarget.value) })} /></div></div>
      <div className="line-total"><span>Line total</span><b>{r.valid ? money(r.lines[i], currency) : '—'}</b></div>
      <button type="button" className="button-secondary remove-btn" disabled={rows.length === 1} aria-label={`Remove component ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== row.id))}>Remove</button>
    </div>)}</div>
    <button type="button" className="button-secondary" disabled={rows.length >= 50} onClick={() => { setRows((rs) => [...rs, { id: nextId, label: `Component ${rs.length + 1}`, unit: 'unit', quantity: 1, unitCost: 0 }]); setNextId(nextId + 1); }}>Add component</button>
    {!r.valid && <p className="form-error" role="alert">Check your input: 1 to 50 lines, quantities 0 to 1 billion, unit costs 0 to 1 trillion, contingency 0 to 100%.</p>}
    <div className="results-panel" aria-live="polite">
      <div className="result-top"><span>ESTIMATED PROJECT BUDGET</span><b>{r.valid ? money(r.total, currency) : 'Check input'}</b><small>Subtotal plus contingency</small></div>
      <div className="result-metrics"><div><span>Subtotal</span><b>{r.valid ? money(r.subtotal, currency) : '—'}</b></div><div><span>Contingency ({compact(contingency)}%)</span><b>{r.valid ? money(r.contingency, currency) : '—'}</b></div><div><span>Lines</span><b>{rows.length}</b></div></div>
      <div className="result-foot">Estimate from your own inputs; not a quotation or market benchmark.</div>
    </div>
  </CalculatorShell>;
}

type VCrit = { id: number; name: string; weight: number; scores: number[]; source: string };

function VendorComparison({ page }: { page: PageData }) {
  const [names, setNames] = useState(['Vendor A', 'Vendor B', 'Vendor C', 'Vendor D']);
  const [count, setCount] = useState(2);
  const blank = (id: number): VCrit => ({ id, name: `Criterion ${id}`, weight: 1, scores: [0, 0, 0, 0], source: '' });
  const [crits, setCrits] = useState<VCrit[]>([blank(1), blank(2), blank(3)]);
  const [nextId, setNextId] = useState(4);
  const up = (id: number, patch: Partial<VCrit>) => setCrits((cs) => cs.map((c) => c.id === id ? { ...c, ...patch } : c));
  const r = calculateVendorScores({ criteria: crits.map(({ weight, scores }) => ({ weight, scores })), vendorCount: count });
  const num = (v: string) => v === '' ? 0 : Number(v);
  const best = r.valid ? Math.max(...r.totals) : 0;
  return <CalculatorShell page={page}
    formula="Weighted score = sum(weight × score) ÷ sum(weights), on a 0 to 5 scale. A criterion with weight 0 is ignored. Scores are entered by you; nothing is looked up or verified."
    example="Weights 3 and 1. Vendor A scores 5 and 1 → (3×5 + 1×1) ÷ 4 = 4.0. Vendor B scores 2 and 4 → (3×2 + 1×4) ÷ 4 = 2.5.">
    <div className="calculator-title"><h2>Compare vendors on your criteria.</h2><p>Score only what you can support. Use the source note to record where each judgment came from.</p></div>
    <div className="field-grid"><div className="field"><label htmlFor="v-count">Number of vendors</label><small>2 to 4.</small><div className="input-wrap"><select id="v-count" value={count} onChange={(e) => setCount(Number(e.currentTarget.value))}>{[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></div></div></div>
    <div className="field-grid vendor-names">{names.slice(0, count).map((n, i) => <div className="field" key={i}><label htmlFor={`v-n-${i}`}>Vendor {i + 1} name</label><div className="input-wrap"><input id={`v-n-${i}`} type="text" maxLength={40} value={n} onChange={(e) => setNames((ns) => ns.map((x, j) => j === i ? e.currentTarget.value : x))} /></div></div>)}</div>
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Criteria and scores"><table className="vendor-table">
      <thead><tr><th scope="col">Criterion</th><th scope="col">Weight (0–100)</th>{names.slice(0, count).map((n, i) => <th scope="col" key={i}>{n || `Vendor ${i + 1}`} (0–5)</th>)}<th scope="col">Source note</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{crits.map((c, ci) => <tr key={c.id}>
        <th scope="row"><label className="sr-only" htmlFor={`v-c-${c.id}`}>Criterion {ci + 1} name</label><input id={`v-c-${c.id}`} className="cell-input" type="text" maxLength={60} value={c.name} onChange={(e) => up(c.id, { name: e.currentTarget.value })} /></th>
        <td><label className="sr-only" htmlFor={`v-w-${c.id}`}>Weight for criterion {ci + 1}</label><input id={`v-w-${c.id}`} className="cell-input num" type="number" min={0} max={100} step="any" value={c.weight} onChange={(e) => up(c.id, { weight: num(e.currentTarget.value) })} /></td>
        {names.slice(0, count).map((n, vi) => <td key={vi}><label className="sr-only" htmlFor={`v-s-${c.id}-${vi}`}>Score for {n || `vendor ${vi + 1}`}, criterion {ci + 1}</label><input id={`v-s-${c.id}-${vi}`} className="cell-input num" type="number" min={0} max={5} step="any" value={c.scores[vi]} onChange={(e) => up(c.id, { scores: c.scores.map((x, j) => j === vi ? num(e.currentTarget.value) : x) })} /></td>)}
        <td><label className="sr-only" htmlFor={`v-r-${c.id}`}>Source note for criterion {ci + 1}</label><input id={`v-r-${c.id}`} className="cell-input" type="text" maxLength={120} placeholder="e.g. vendor docs, 2026-12-02" value={c.source} onChange={(e) => up(c.id, { source: e.currentTarget.value })} /></td>
        <td><button type="button" className="button-secondary remove-btn" disabled={crits.length === 1} aria-label={`Remove criterion ${ci + 1}`} onClick={() => setCrits((cs) => cs.filter((x) => x.id !== c.id))}>Remove</button></td>
      </tr>)}</tbody></table></div>
    <button type="button" className="button-secondary add-btn" disabled={crits.length >= 20} onClick={() => { setCrits((cs) => [...cs, blank(nextId)]); setNextId(nextId + 1); }}>Add criterion</button>
    {!r.valid && <p className="form-error" role="alert">Check your input: weights 0 to 100 with a total above zero, scores 0 to 5, and 1 to 20 criteria.</p>}
    <div className="results-panel" aria-live="polite">
      <div className="result-top"><span>WEIGHTED SCORE · 0 TO 5 · YOUR INPUT</span><b>{r.valid ? 'Side-by-side result' : 'Check input'}</b><small>Total weight: {r.valid ? compact(r.weightSum) : '—'}</small></div>
      <div className="result-metrics">{names.slice(0, count).map((n, i) => <div key={i}><span>{n || `Vendor ${i + 1}`}</span><b>{r.valid ? `${r.totals[i].toFixed(2)}${r.totals[i] === best && r.totals.filter((t) => t === best).length === 1 ? ' · highest' : ''}` : '—'}</b></div>)}</div>
      <div className="result-foot">A higher score reflects your weights and judgments only. It is not a WarihKarya rating, test result, or recommendation.</div>
    </div>
  </CalculatorShell>;
}

function ChecklistPage({ page }: { page: PageData }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const total = CHECKLIST_ITEMS.flatMap((g) => g.items).length;
  const count = Object.values(checked).filter(Boolean).length;
  return <><PageIntro page={page} /><section className="container checklist-section">
    <div className="checklist-toolbar"><div><span className="sidebar-label">PROGRESS</span><b>{count} / {total} complete</b></div><div className="progress-track"><i style={{ width: `${(count / total) * 100}%` }} /></div><button className="button-secondary" type="button" onClick={() => window.print()}>Print checklist</button></div>
    <div className="checklist-groups">{CHECKLIST_ITEMS.map((g) => <fieldset className="checklist-group" key={g.group}><legend>{g.group}</legend>{g.items.map((item) => <label className="check-item" key={item}><input type="checkbox" checked={!!checked[item]} onChange={(e) => setChecked((c) => ({ ...c, [item]: e.currentTarget.checked }))} /><span className="custom-checkbox" aria-hidden="true">✓</span><span>{item}</span></label>)}</fieldset>)}</div>
    <p className="disclaimer">This checklist organizes process questions; it is not a certification or product recommendation. Checks live in this tab's memory and are not sent to a server.</p>
  </section></>;
}

function SearchPage() {
  const [query, setQuery] = useState('');
  useEffect(() => { setQuery(new URLSearchParams(window.location.search).get('q') || ''); }, []);
  const matches = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return PAGES.filter((p) => p.indexable && terms.every((t) => `${p.title} ${p.description} ${p.heading} ${(p.tags || []).join(' ')}`.toLowerCase().includes(t)));
  }, [query]);
  const searchPage = PAGES.find((p) => p.kind === 'search')!;
  return <><PageIntro page={searchPage} /><section className="container search-results">
    <SearchForm id="query-page" className="search-page-form" value={query} onChange={setQuery} />
    <div className="results-heading"><h2>{query ? `${matches.length} result${matches.length === 1 ? '' : 's'} for “${query}”` : 'Start with a keyword.'}</h2><p>{query ? 'Results come from the editorial and tool pages available in the portal.' : 'Try terms such as ROI, CRM, cost, procurement, or industry.'}</p></div>
    {query && matches.length === 0 && <div className="empty-state"><b>No matching pages yet.</b><p>Try a broader term, such as “software”, “cost”, or “ROI”.</p></div>}
    {matches.length > 0 && <div className="search-result-list">{matches.map((p) => <a href={p.path} key={p.path}><span className="sidebar-label">{p.eyebrow}</span><h3>{p.heading}</h3><p>{p.description}</p></a>)}</div>}
  </section></>;
}

function NotFound() {
  return <section className="not-found container"><span className="not-found-code">404</span><Eyebrow>PAGE NOT FOUND</Eyebrow><h1>This path does not exist yet.</h1><p>Use the navigation or search to get back to available resources.</p><SearchForm id="query-404" className="search-page-form" /><ArrowLink href="/">Back to home</ArrowLink></section>;
}

export function App({ pathname }: AppProps) {
  const current = normalizePath(pathname);
  const page = pageFor(current);
  let content: React.ReactNode;
  if (!page) content = <NotFound />;
  else if (page.kind === 'home') content = <HomePage />;
  else if (page.kind === 'search') content = <SearchPage />;
  else if (page.kind === 'tool' && current.endsWith('/roi-calculator/')) content = <ROICalculator page={page} />;
  else if (page.kind === 'tool' && current.endsWith('/project-cost-estimator/')) content = <ProjectCostEstimator page={page} />;
  else if (page.kind === 'tool' && current.endsWith('/vendor-comparison/')) content = <VendorComparison page={page} />;
  else if (page.kind === 'tool') content = <TCOCalculator page={page} />;
  else if (page.kind === 'checklist') content = <ChecklistPage page={page} />;
  else if (page.kind === 'industry') content = <IndustryPage page={page} />;
  else if (page.kind === 'policy') content = <PolicyPage page={page} />;
  else if (page.kind === 'topic') content = <TopicPage page={page} />;
  else content = <PillarPage page={page} />;
  return <Layout>{content}</Layout>;
}
