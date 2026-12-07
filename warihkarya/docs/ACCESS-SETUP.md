# Admin login with Cloudflare Access

WarihKarya does not run its own login. Cloudflare Access authenticates the administrator at the edge and sends a signed JWT (`Cf-Access-Jwt-Assertion`). The Worker (`worker/access.ts`) verifies the signature, issuer, audience, and expiry on **every** admin request, then checks the email against the `ADMIN_EMAIL` allowlist (`worker/auth.ts`). Cross-origin writes are rejected by an `Origin` check. Better Auth is not used.

## One-time setup (Cloudflare dashboard)

1. **Zero Trust → Settings**: note your team domain (`<team>.cloudflareaccess.com`). Choose a login method (one-time PIN to email is enough for a single admin).
2. **Zero Trust → Access → Applications → Add → Self-hosted**. Add these paths on the production domain (do **not** put the public site behind Access):
   - `warihkarya.com/api/admin/*`
   - `warihkarya.com/preview/*`
   - `warihkarya.com/admin/*` (the admin screens; the Worker also refuses them without a valid Access identity)
3. **Policy**: Action *Allow*, rule *Emails* = the single administrator's address. Add no other rules and no "Everyone".
4. Copy the application's **Audience (AUD) tag**.
5. Edit `wrangler.jsonc`: set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` (not secrets).
6. `wrangler secret put ADMIN_EMAIL` (same address as the policy).
7. `wrangler d1 create warihkarya`, put its ID in `wrangler.jsonc`, then `pnpm db:migrate:remote`.
8. Deploy to staging first. `workers_dev` and `preview_urls` are disabled so the Worker is only reachable through the Access-protected domain.

## Smoke tests

- Open `/preview/<id>` or call `/api/admin/articles` while logged out: you are sent to the Access login (or get 401 if calling the API directly).
- Log in as the admin: the API returns 200.
- Log in as any other email: Access blocks you; if a token were ever issued for another email, the Worker returns 403.
- Send a request with a forged `Cf-Access-Jwt-Assertion`: 401.
- RUtusDev login (Supabase Auth) is unaffected: nothing in RUtusDev was changed.

## Failure behaviour

Missing or malformed `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD`, an unreachable certs endpoint, or a missing `ADMIN_EMAIL` all fail closed (401/403). The team domain must match `*.cloudflareaccess.com`.

## Not covered by Cloudflare Access

Access protects who can reach admin routes. You still need CSRF protection (done: `Origin` check), input validation and output escaping (done), and rate limiting (declare the optional `RATE_LIMITER_ADMIN` binding).

## Staging
Staging is a separate Worker (`warihkarya-staging`), D1 (`warihkarya-staging`), R2 bucket, domain (`staging.warihkarya.com`), and its own Access application, so it has its **own AUD tag**. Environments do not inherit bindings or vars in Wrangler; `wrangler.jsonc` repeats them under `env.staging`.

1. `wrangler d1 create warihkarya-staging` and `wrangler r2 bucket create warihkarya-media-staging`; put the D1 ID in `env.staging`.
2. Create a second Access application for `staging.warihkarya.com` (same three paths, same single-email policy); put its AUD in `env.staging.vars.ACCESS_AUD`.
3. `wrangler secret put ADMIN_EMAIL --env staging`
4. `pnpm check:release -- staging` (or just run `pnpm deploy:staging`, which runs the check first), then `pnpm db:migrate:staging`, then `pnpm deploy:staging`.
5. Run the smoke tests above against the staging domain.

`pnpm check:release` fails while any placeholder remains, if `workers_dev`/`preview_urls` are on, if production and staging share a D1 or R2 resource, if `better-auth` is installed (see `DECISIONS.md`), or if Worker code imports Supabase/RUtusDev.
