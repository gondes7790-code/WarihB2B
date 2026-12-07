import { createHandler } from './index.ts';
import { resolveAccessSession } from './access.ts';

// Production entrypoint: Cloudflare Access identity + server-side ADMIN_EMAIL allowlist.
export default createHandler(resolveAccessSession);
