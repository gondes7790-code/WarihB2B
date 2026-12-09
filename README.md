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

"Ink & Sky" — a minimalist theme layered on `src/styles.css` via `src/theme.css` (imported after it). Reference: bold grotesk headlines, large rounded pastel cards, alternating white and near-black sections, one bright accent, and a floating pill navigation at the bottom of the screen. The reference's yellow accent is replaced by Warih sky blue.

Tokens (top of `src/theme.css`): ink `#0A0F1C`, sky accent `#38BDF8` (always paired with ink text, never white), cerulean ink `#0369A1` for small link text, border `#E3E8EF`, ice `#F5F7FA`. Pastel card tones: sky `#DCF0FC`, lilac `#E6E2FB`, mint `#DAF3E7`, sand `#FBEECF`, rose `#FBE1E6`. Plus Jakarta Sans for headlines, navigation and CTAs; Inter for body text, tables, numbers and calculators. Radius 20 px for cards and 28 px for large tiles; buttons are pills; no gradients except the soft sky glow in the tools band and footer.

Navigation: a slim top bar (logo + search) and a fixed bottom pill (`FloatNav` in `App.tsx`) with Software, Costs, a Tools CTA, Industries and a More menu. Body has 104 px bottom padding so the pill never covers content; it is hidden when printing.

Home page: hero + search, four stat cards, four path tiles, six industry tiles, dark tools band, methodology, latest list, FAQ accordion, closing CTA. The old software-comparison and cost-guide sections were folded into the path tiles and the latest list.

## Structured data

`scripts/prerender.mjs` injects Organization and WebSite (home), BreadcrumbList (all inner pages), and Article (framework pages) as JSON-LD. There is no Product, Review, rating, price, or FAQPage markup because no vendor data exists and rich results are not promised.

## Backend (Cloudflare Worker)

`worker/`, `migrations/`, and `wrangler.jsonc` hold the editorial backend: D1 articles with a draft -> review -> published workflow, Cloudflare Access admin login (decision: `docs/DECISIONS.md`), taxonomy and author CRUD, vendors with sourced pricing, sourced comparisons, R2 media, and a public search API. See `docs/API.md`, `docs/ACCESS-SETUP.md`, and `docs/FIRST-MILESTONE.md`. Run `pnpm test` (frontend and Worker tests), `pnpm typecheck` and `pnpm typecheck:worker`.

## Implementation boundaries

Calculators compute in the browser and send nothing to a server. The only thing the pages send is the analytics beacon (page path and referrer, no cookie). No vendor, price, score, or test result is invented. Admin screens are in `public/admin/` (`/admin/`: overview, articles with AI import and Markdown preview, vendors, comparisons, taxonomy, media, Prompt Builder, activity log); public vendor and comparison pages are at `/vendors/` and `/compare/`. Browser test: `pnpm test:e2e` (needs Python Playwright). Visitor analytics are built in (`docs/ANALYTICS.md`, admin screen `#/stats`). Not built yet: public tag pages, downloadable templates, and deployment. Nothing here touches RUtusDev or its Supabase Auth.
