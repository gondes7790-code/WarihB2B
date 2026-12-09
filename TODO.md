# Status — WarihKarya preview

## Done in this package
- English-language site (`lang="en"`), all copy, metadata, calculators, tests, and docs.
- Homepage structure: hero, audience strip, four pillars, software evaluation frameworks, cost intelligence, free tools, industries, methodology, latest resources, footer.
- Header per design: logo, four menu items, search, "Business Calculators" CTA. Mobile: logo + search icon, visible search bar, swipeable category row.
- Article template for framework pages: breadcrumb, H1, byline, executive summary, overview figure, sticky-column criteria table, checklist, methodology, FAQ, affiliate disclosure, "On this page" and related-resource sidebar (about 70:30).
- ROI and TCO calculators with currency label selector; Project Cost Estimator (line items, contingency, 2-decimal rounding) and Vendor Comparison tool (2 to 4 vendors, user-entered weights, 0-5 scores, source notes, no vendor data supplied); checklist; static search; 404; sitemap with lastmod; robots; JSON-LD.
- Fixed: prerender left a stray `</div>` on every page (non-greedy root replacement). The shell now uses an explicit `<!--ssr-outlet-->` marker.
- Fixed: OG image is now PNG (SVG is not supported by most social crawlers); text translated.

## Verified (offline sandbox)
- `node --test scripts/*.test.mjs`: 15 of 15 pass (adds project cost and vendor score formulas, edge cases).
- SSR bundle (esbuild) + prerender: 31 routes plus 404; each page has one H1, balanced `<div>` tags, and no Indonesian text left.
- Visual check at 1280 px and 390 px: no horizontal page scroll.
- Real-browser test (Playwright, esbuild client bundle): the cost estimator returns 27,500 and the vendor tool 4.00 vs 2.50, both matching the documented worked examples; no page errors apart from blocked Google Fonts offline.

## Not verified here
- `pnpm install`, `vite build`, `pnpm typecheck` (no network: Vite and `@types/react` could not be installed). Run them locally first.
- Hydration in a real browser against the Vite client bundle.

## Roadmap (not started)
P0 audit of the full RUtusDev repo (Git, migrations, wrangler); admin screens; public vendor, comparison and tag pages; downloadable templates (budget, SOP, reports); R2 media; staging and production.

## Backend status (merged package)
- Worker side (milestone 1 and 2) is merged into this package: see `pnpm test` for the current count.
- Run `pnpm install` (not `--frozen-lockfile`) once: `pnpm-lock.yaml` predates the `wrangler` and `@cloudflare/workers-types` devDependencies.
- Dynamic article pages are served by the Worker from the prerendered home page's header, footer, and CSS. They ship no client JS (the site header has no scripts, so nothing is lost).
- Done since: staging `env` block, `pnpm check:release`, comparison API (migration 0003), ADR-001 (Cloudflare Access). 52 tests pass (`node --test scripts/*.test.mjs test/*.test.mjs`); `tsc -p tsconfig.worker.json` is clean.
- Done since: admin screens (`/admin/`), public vendor and comparison HTML pages, sitemap entries, browser end-to-end test (`pnpm test:e2e`, passes in Chromium).
- Open: public tag pages, downloadable templates, real deploy. Before first deploy of analytics: `wrangler secret put ANALYTICS_SALT`, run `pnpm db:migrate:remote`.
- Not run offline: `pnpm install`, `vite build`, `tsc` for the frontend config, `wrangler dev`, real D1/R2/Access.
