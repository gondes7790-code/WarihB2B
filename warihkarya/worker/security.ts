// Security headers for every Worker response (HTML, API). WarihKarya-specific; independent of RUtusDev.
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' data:", "connect-src 'self'",
  "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'", 'upgrade-insecure-requests',
].join('; ');
const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const PERMS = 'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()';

export function secure(r: Response, pathname: string, reportOnly = false): Response {
  if (r.status === 101) return r;
  const h = new Headers(r.headers);
  const locked = /^\/(api|preview|admin)(\/|$)/.test(pathname);
  h.set(reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy', /^\/api(\/|$)/.test(pathname) ? API_CSP : CSP);
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', locked ? 'no-referrer' : 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', PERMS);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (locked) { h.set('Cross-Origin-Resource-Policy', 'same-origin'); h.set('X-Robots-Tag', 'noindex, nofollow, noarchive'); h.set('Cache-Control', 'no-store'); }
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
