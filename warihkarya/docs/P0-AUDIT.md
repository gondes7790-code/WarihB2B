# P0 audit — RUtusDev-main archive vs. WarihKarya guide (2 Dec 2026)

Archive audited: `RUtusDev-main__1___31_.zip` (141 files, no `.git`, so branch/commit/working-tree state could not be recorded).

## Findings

| # | Finding | Impact |
|---|---------|--------|
| 1 | The archive is plain RUtusDev. There is **no WarihKarya folder**, no D1 migration `0003`, no Better Auth, no D1 binding, and no mention of "warih" anywhere. The guide's "foundations already prepared" are not in this archive. | The guide's status section cannot be confirmed from this file. They may live in another archive or branch. Send it if it exists. |
| 2 | Only migrations present: Supabase SQL (`supabase/migrations/2026112x…`, `schema.sql`). Nothing under D1. | WarihKarya starts a fresh D1 schema (`migrations/0001_editorial_core.sql`). |
| 3 | RUtusDev Worker (`worker/index.ts`, 858 lines) is built on Supabase REST + Supabase Auth (MFA via aal2). `wrangler.jsonc` uses `keep_vars`, R2 `MEDIA`, Images, 6 rate limiters, AI, cron. | Must stay untouched. WarihKarya gets its own `wrangler.jsonc`, name, D1 and secrets. |
| 4 | `web/.env` is committed (public Vite values only: site URL, Turnstile **site** key, empty beacon token). `.gitignore` ignores `.dev.vars` but not `web/.env`. | Acceptable only while it holds public values; never put secrets there. |
| 5 | `check-release.mjs` guards placeholders, MFA, origin, and stale admin files. | Good pattern; WarihKarya needs an equivalent before launch (not yet written). |
| 6 | Reusable ideas (not copied): header policy in `worker/security.ts` (CSP, HSTS, COOP, CORP, locked API CSP), Origin check on writes, rate-limit bindings. | Re-implemented in `warihkarya/worker/` with no import from RUtusDev. |

## RUtusDev boundary check
No RUtusDev file was modified, copied over, or referenced by the WarihKarya code. The WarihKarya Worker has no Supabase dependency.

## Gate result
Gate "do not add features before checking git/migrations/env/build": git state not checkable (no `.git`); migrations: none for WarihKarya exist; env: separate config created; build: not runnable offline. Work therefore proceeded only on the new, isolated WarihKarya Worker.


## Update: auth decision
The single-admin login is now Cloudflare Access instead of Better Auth (owner decision, see DECISIONS.md ADR-001 and ACCESS-SETUP.md). The guide's Better Auth migration items no longer apply.
