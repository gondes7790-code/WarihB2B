# Worker API reference (milestone 2)

All `/api/admin/*` and `/preview/*` routes sit behind Cloudflare Access and are re-checked in the Worker (valid JWT, `ADMIN_EMAIL` allowlist, `Origin` check on writes). Errors: 401 no session, 403 wrong user or origin, 404 unknown, 409 conflict or rule violation, 422 validation (`details: string[]`).

## Articles (`/api/admin/articles`)
`GET ?status=` list · `POST` create · `GET/PUT/DELETE /:id` · `POST /:id/status {status}` · `GET /:id/revisions`

New optional fields on create/update: `category_id`, `industry_id` (string or `null`), `author_id` (defaults to `editorial-team`), `tag_ids` (up to 10 unique ids; replaces the whole set). Every id must exist (422 otherwise). Responses include `tag_ids`. Revisions snapshot these too.

## Categories, tags, industries, authors
`/api/admin/categories`, `/tags`, `/industries`: fields `slug` (unique), `name`, `description`.
`/api/admin/authors`: fields `name`, `bio`.
Each: `GET` list · `POST` · `GET/PUT/DELETE /:id`.
Delete rules: a category, industry, or author used by a **live** article returns 409 `in_use` (soft-deleted articles are detached; their author falls back to `editorial-team`). Deleting a tag detaches it everywhere. `editorial-team` cannot be deleted.

## Vendors and pricing (`/api/admin/vendors`)
`GET` · `POST {slug,name,website_url?,summary?}` · `GET/PUT/DELETE /:id` (GET includes `pricing`) · `POST /:id/status {status: draft|published}`
Publishing needs `summary` and `website_url`.
`/:id/pricing`: `GET` · `POST` · `GET/PUT/DELETE /:pricing_id`.
A price row **requires** `plan_name`, `currency` (ISO-style, uppercase), `billing_period` (`month|year|one_time|custom`), `source_url` (http/https) and `verified_at` (YYYY-MM-DD, not in the future). `price_amount` is exact decimal text (up to 2 decimals) or `null` for "contact sales". There are no rating, score, or ranking fields by design.

Public read-only: `GET /api/vendors` and `GET /api/vendors/:slug` (published only; pricing always shows `source_url` and `verified_at`).

## Media / R2 (`/api/admin/media`)
`POST ?filename=&alt=` with the raw image as the body and a matching `Content-Type` (`image/png|jpeg|webp`, max 5 MB, `Content-Length` required). The file signature must match the declared type; SVG is refused. Response includes `url` (`/media/<uuid>.<ext>`) and a ready `markdown` line.
`GET` list · `GET/PUT {alt}/DELETE /:id`. Delete returns 409 while a live article embeds the file.
Public: `GET /media/<uuid>.<ext>` (served from R2 through the Worker, immutable cache; a deleted file stops being served immediately).
In article Markdown, an image is only rendered when it sits on its own line and points to `/media/…`: `![alt text](/media/<uuid>.png)`.

## Search
`GET /api/search?q=` (2–80 characters): published articles (title matches first, then summary, then body; max 20) and published vendors (max 10). `%`/`_` are literal. Optional `RATE_LIMITER_PUBLIC` binding applies. This is a LIKE search; move to FTS5 if the corpus grows past a few thousand rows (D1 cannot export databases containing virtual tables).

## Admin screens and public pages
`/admin/` serves the admin app (`public/admin/`, plain ES modules, no build step: overview with stale-fact alerts, articles with workflow, revisions, Markdown preview and AI import, vendors with pricing, comparisons with a sourced cell editor, taxonomy, media, Prompt Builder, activity log). The Worker returns 401/403 for it like any admin route, sends `noindex` and `no-store`, and every action goes through `/api/admin/*`. All data is inserted as text, never as HTML.
Public HTML: `/vendors/`, `/vendors/:slug/`, `/compare/`, `/compare/:slug/` (published only; canonical URL, breadcrumbs, source link and check date on every fact, disclaimer; no Product/Review/rating markup). Empty indexes are `noindex`. Both are in `sitemap.xml`; `/admin/` is disallowed in `robots.txt`.

## Deploy additions
1. `wrangler r2 bucket create warihkarya-media`
2. `pnpm db:migrate:remote` (applies `0002_taxonomy_vendors_media.sql`)
3. `wrangler.jsonc` already declares the `MEDIA` binding and routes `/media/*` through the Worker.

## Comparisons (`/api/admin/comparisons`, migration 0003)
`GET` · `POST {slug,title,summary?,methodology?}` · `GET/PUT/DELETE /:id` (GET returns `criteria`, `items`, `cells`) · `POST /:id/status {status: draft|published}`
`POST /:id/criteria {label}` (max 15) · `DELETE /:id/criteria/:cid` · `POST /:id/items {vendor_id}` (max 6, no duplicates) · `DELETE /:id/items/:iid`
`PUT /:id/cells {item_id, criterion_id, value, source_url, verified_at}`: upsert one fact. Source URL (http/https) and check date (YYYY-MM-DD, not in the future) are required.
Publishing needs `summary`, `methodology`, at least 2 products that are **published vendors**, at least 1 criterion, and a sourced cell for every product × criterion (409 `not_publishable` lists what is missing). Adding or removing products/criteria on a published comparison returns 409 `unpublish_first`. There are no score, rating, or rank fields by design.
Public read-only: `GET /api/comparisons` and `GET /api/comparisons/:slug` (published only; `checked_at` is the oldest cell date; includes a disclaimer; hidden again if any product's vendor is unpublished). There is no HTML comparison page yet.

## Admin helpers (`worker/adminTools.ts`)
- `GET /api/admin/me` -> `{ email }` (the signed-in admin).
- `GET /api/admin/summary` -> counts by status for articles, vendors and comparisons, media count, and the lists the Overview screen shows: `stale_articles` (published, `verified_at` older than 90 days), `stale_prices`, `in_review`, `recent`.
- `GET /api/admin/logs?limit=1..200` -> latest `activity_logs` rows.
- `POST /api/admin/markdown` `{ body_md }` -> `{ html, headings }` from `worker/md.ts`, the same renderer as public pages, so the editor Preview matches what readers get.

## Admin front-end notes
- `public/admin/fields.js`: the `@@ Label` import parser, the Markdown normaliser (turns AI output into the dialect `worker/md.ts` renders: `##`/`###`, bullets, bold, links, `/media/` images), editorial checks and import plans. `promptBuilder.js`: the prompts. Both are pure and covered by `test/admin-tools.test.mjs`.
- The renderer has no numbered lists, tables, italics or quotes. The prompts forbid them and the importer converts them (tables and numbered lists become bullets), with a warning for each change.
- `seo_title` is used as the whole `<title>`, so prompts and the importer keep the ` | WarihKarya` suffix inside the 70-character limit.
