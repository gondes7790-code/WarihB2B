# First milestone status (guide section 11)

Target: dynamic articles from D1 with SSR and SEO metadata; the single admin can create a draft, preview, and publish.

Done and tested (`pnpm test:worker`, 14 tests on the real migration SQL via a D1-compatible shim): article CRUD API, soft delete, revisions, activity log, draft → in_review → published workflow with publish rules, SSR article pages (title, description, canonical, Article + BreadcrumbList JSON-LD, robots), draft protection (404, not in sitemap, preview needs admin), dynamic sitemap merge, hub pages listing published articles, safe Markdown subset (stored-XSS escaping), CSRF Origin check, security headers, 401/403 boundaries.

Also done and tested: Cloudflare Access login (JWT signature/issuer/audience/expiry checks, allowlist, fail-closed config; see ACCESS-SETUP.md).

Done in milestone 2 (see API.md): taxonomy/author CRUD, vendor/pricing tables, R2 media, search over D1. Milestone 3: sourced comparison API (migration 0003). Milestone 4: admin screens (`/admin/`) and public vendor/comparison pages, verified in Chromium (`pnpm test:e2e`). Not done: public tag pages, analytics. Not run: Access against a real Cloudflare account, wrangler dev, D1 remote migration, deploy.
