# Decision record

## ADR-001 — Admin login uses Cloudflare Access, not Better Auth

- **Status:** Accepted. Confirmed by the project owner on 7 Dec 2026.
- **Replaces:** the guide's "Better Auth single-admin" (Panduan_Lanjutan_Project_WarihKarya.pdf, sections 1, 3, 8, 12 and Appendix A).
- **Decision:** WarihKarya has no login system of its own. Cloudflare Access authenticates the one administrator at the edge. The Worker verifies the signed JWT on every admin request (`worker/access.ts`) and checks the email against the `ADMIN_EMAIL` secret (`worker/auth.ts`).
- **Why it fits a single admin:** there are no password, session, or user tables to secure, no public signup surface, and no setup token to provision and retire. Login policy (one-time PIN, MFA, session length) is managed in Zero Trust.
- **What replaces the guide's Better Auth requirements:**

| Guide requirement | Now |
|---|---|
| Better Auth session in the Worker | Verified Access JWT (signature, issuer, audience, expiry) |
| Single-admin allowlist | Access policy (one email) **and** `ADMIN_EMAIL` check in the Worker |
| Public signup disabled | No signup exists |
| One-time setup token | Not needed |
| CSRF protection | `Origin` check on every write (unchanged) |
| Cookie flags (Secure/HttpOnly/SameSite) | Set by Cloudflare on `CF_Authorization` |
| Turnstile | Not needed: no public login form. Re-add only if a public form (e.g. contact) is built |
| Login rate limiting | Handled by Access; optional `RATE_LIMITER_ADMIN` for the API |

- **RUtusDev:** unchanged. It keeps Supabase Auth. Nothing in this repo imports it.
- **Trade-offs accepted:** the admin depends on a Cloudflare account and a Zero Trust team; local development needs a stub identity (tests inject one); the Access application must cover `/api/admin/*`, `/preview/*`, and `/admin/*`.
- **Guard:** `pnpm check:release` fails if `better-auth` appears in `package.json` or if the Access settings are placeholders.
- **To reverse:** write a new ADR first, then add Better Auth tables by migration. Do not run both login systems side by side.

## Deviations from the PDF still awaiting the owner's confirmation

These were chosen while building and have not been confirmed. Say so if you want any changed.

| Guide | Built | Note |
|---|---|---|
| Migration `0003` adds the foundation tables | Migrations `0001`–`0002` are the foundation; `0003_comparisons.sql` adds comparisons | The guide's `0003` was not in the files provided |
| Separate `software_products` and `research_sources` | Vendors carry products' pricing; every price/comparison cell stores its own `source_url` and `verified_at` | Simpler, still traceable. Split later if one vendor needs many products |
| `analytics_daily` | Built (migration `0004`, `docs/ANALYTICS.md`): first-party aggregates, no cookie, no raw IP/UA, dedup hash deleted after 2 days, aggregates kept 400 days | Same design as the AutoTur project. Day boundary is Asia/Jakarta |
| Admin screens | Built as a dependency-free vanilla-JS app in `public/admin/` (not React), served only to the verified admin | Keeps the admin independent of the React build; say so if you want React |
| Public vendor/comparison pages | `/vendors/` and `/compare/` (not under a pillar) so they cannot collide with article slugs | Change the prefixes if you prefer another URL scheme |
| Template downloads | Not built | See `TODO.md` |
