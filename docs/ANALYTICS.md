# Visitor analytics

First-party, aggregate, cookie-free. Same design as the AutoTur project, adapted to this repo.

## Flow
`public/beacon.js` -> `POST /api/analytics/collect` -> daily aggregates in D1 -> `GET /api/admin/analytics/summary` -> admin screen **Visitors** (`/admin/#/stats`) and the 7-day card on **Overview**.

The beacon is loaded by the static shell (`index.html`, so every prerendered page) and by worker-rendered pages (`page()` in `worker/public.ts`: articles, vendors, comparisons). It sends only the page path and the referrer.

## What is measured
| Metric | Meaning |
|---|---|
| Pageviews | Public pages that loaded and sent the beacon |
| Visitors | Estimated unique visitors per day (daily hash), summed over the range; someone returning on another day counts again |
| Sessions | New session after 30 minutes of inactivity |
| Sources | Direct, Organic Search, Social, Referral (+ host) |
| Devices / Countries | Desktop, mobile, tablet; country from Cloudflare, shown only when the range has >= 20 visitors |

Ignored: bots, verified bots, Do Not Track, Global Privacy Control, `noindex` pages (404, previews), `/admin`, `/api`, `/preview`, `/search`, `/media`, cross-origin posts, reloads within 3 seconds. Filters (section or path) can only count pageviews.

## Privacy
No raw IP, no raw user agent, no cookie. The dedup key is `sha256(ANALYTICS_SALT | Jakarta date | IP | UA)`, not reversible and not linkable across days. The daily cron (20:00 UTC = 03:00 Asia/Jakarta) deletes dedup rows older than 2 days and aggregates older than 400 days. The privacy page (`src/data.ts`) discloses this; have it reviewed before launch.

## Setup
1. `wrangler secret put ANALYTICS_SALT` (>= 32 random characters; add `--env staging` for staging). **Without it nothing is measured** and the admin shows a warning.
2. `pnpm db:migrate:remote` (staging: `pnpm db:migrate:staging`) to apply `migrations/0004_analytics.sql`. If you forget, the Worker creates the tables itself on first use (same statements, idempotent).
3. `pnpm deploy` (wrangler.jsonc declares the `RATE_LIMITER_COLLECT` binding and the daily cron; `namespace_id` 3004 / 3005 only has to be unique in your Cloudflare account).
4. Local: copy `.dev.vars.example` to `.dev.vars`, run `pnpm build`, then `pnpm dev:api`.

## Files
`migrations/0004_analytics.sql`, `worker/analytics.ts`, `public/beacon.js`, `public/admin/v-stats.js`, `test/analytics.test.mjs`.
