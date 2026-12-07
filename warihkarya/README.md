# WarihKarya — B2B Authority & Resource Portal

English-language public preview of WarihKarya, built with Vite + React + TypeScript. Routes are prerendered to static HTML at build time. The preview covers the four content pillars (Software Reviews, Cost Guides, Templates & Tools, Industries), six industry pages, policy pages, a static search index, the procurement checklist, ROI, TCO and project cost calculators, and a vendor comparison tool.

## Run and verify

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

The preview server serves the prerendered routes, `robots.txt`, `sitemap.xml`, the route manifest, and returns a real 404 status for unknown paths. Default port: `3000`.

## Configuration

Copy `.env.example` to `.env` and set `VITE_SITE_ORIGIN` if the approved domain differs from `https://warihkarya.com`. The origin drives canonical URLs, the sitemap, `robots.txt`, and structured data. Confirm DNS and origin before production. Google Fonts load from an external service and are disclosed on the privacy page.

## Design system

Tokens live at the top of `src/styles.css`: white `#FFFFFF`, ice blue `#F4F9FD`, powder blue `#E0F2FE`, cerulean `#0284C7`, bright azure `#0EA5E9`, deep navy slate `#0F172A`, charcoal slate `#334155`, border blue `#BAE6FD`. Plus Jakarta Sans is used for headings, logo, navigation and CTAs; Inter for body text, tables, numbers, and calculators. One derived colour, `--cerulean-ink` (`#0369A1`), is used for button fills and small link text because white on `#0284C7` is only 4.1:1 contrast. Cards use thin borders, 12 px radius, no heavy shadows, and no gradients. Article text is 18 px on desktop and 16 px on mobile with a 1.65 line height.

## Structured data

`scripts/prerender.mjs` injects Organization and WebSite (home), BreadcrumbList (all inner pages), and Article (framework pages) as JSON-LD. There is no Product, Review, rating, price, or FAQPage markup because no vendor data exists and rich results are not promised.

## Backend (Cloudflare Worker)

`worker/`, `migrations/`, and `wrangler.jsonc` hold the editorial backend: D1 articles with a draft -> review -> published workflow, Cloudflare Access admin login (decision: `docs/DECISIONS.md`), taxonomy and author CRUD, vendors with sourced pricing, sourced comparisons, R2 media, and a public search API. See `docs/API.md`, `docs/ACCESS-SETUP.md`, and `docs/FIRST-MILESTONE.md`. Run `pnpm test` (frontend and Worker tests), `pnpm typecheck` and `pnpm typecheck:worker`.

## Implementation boundaries

Calculators compute in the browser and send nothing to a server. No vendor, price, score, or test result is invented. Admin screens are in `public/admin/` (`/admin/`); public vendor and comparison pages are at `/vendors/` and `/compare/`. Browser test: `pnpm test:e2e` (needs Python Playwright). Not built yet: public tag pages, downloadable templates, analytics, and deployment. Nothing here touches RUtusDev or its Supabase Auth.
