# Implementation notes

**Scope.** This package is a standalone frontend preview derived from `Panduan_Lanjutan_Project_WarihKarya.pdf` and the revision brief. It did not originally contain the Worker, D1 migrations, or CMS (they were merged later, see below), and it has no Git metadata, so branch, commit, and migration state could not be audited from the archive.

**Revision (2 Dec 2026).** Converted the site from Indonesian to English; aligned header, hero copy, homepage sections, article template, typography, and tokens with the B2B design; replaced the OG image with PNG; added JSON-LD; fixed the prerender stray-`</div>` bug; added `.env.example`; added a display-currency selector to the calculators (labels only, no conversion).

**Editorial integrity.** Pages state they are frameworks. Review dates read "Reviewed December 2026" (a constant in `src/data.ts`, not an auto timestamp). No ratings, prices, or test claims exist.

**Leftovers kept on purpose.** `manus-routes.json` and `app.config.ts` come from the original Manus workspace; keep them if you preview there, delete otherwise.

**Auth boundary.** WarihKarya admin login is Cloudflare Access plus a single-admin `ADMIN_EMAIL` allowlist (owner decision, `docs/DECISIONS.md` ADR-001); Better Auth is not used. RUtusDev keeps Supabase Auth and is not touched.

**Next step.** Run the P0 audit in a full Git clone of the repository, then build dynamic routes and the article CMS (first milestone in the guide).

**Revision 2.** Added `/templates-tools/project-cost-estimator/` and `/templates-tools/vendor-comparison/` (guide section 7), with documented formulas, validation, 6 new tests, and worked examples. The vendor tool uses only user-entered scores and says so; it never ships or implies WarihKarya ratings. Then blocked on the full RUtusDev clone for the P0 audit.

**Merge (7 Dec 2026).** Combined `WarihKarya-Portal-EN` (frontend) with the Worker packages (Access login + milestone 2). `WarihKarya-Portal.zip` is the older Indonesian build and is superseded; do not deploy its `dist/`.

**Revision 3 (7 Dec 2026).** Recorded Cloudflare Access as the owner's decision (ADR-001); removed stale Better Auth text; added `env.staging` and a production route in `wrangler.jsonc`; added `pnpm check:release`; added migration `0003_comparisons.sql` with the comparison API (sourced cells, no scores).

**Revision 4 (7 Dec 2026).** Added admin screens (`public/admin/`, vanilla JS, gated by the Worker) and public `/vendors/` and `/compare/` pages with sitemap entries. Removed `bluetooth` from Permissions-Policy (Chrome logged it as unrecognized). Browser test covers: taxonomy, vendor + pricing, article draft -> review -> publish, XSS title, comparison with sourced cells, publish gate, media upload, 401/403 boundary.
