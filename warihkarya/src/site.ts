const configuredOrigin = import.meta.env.VITE_SITE_ORIGIN?.trim();
const defaultOrigin = 'https://warihkarya.com';
const candidate = configuredOrigin || defaultOrigin;

let parsedOrigin: URL;
try {
  parsedOrigin = new URL(candidate);
  if (!['https:', 'http:'].includes(parsedOrigin.protocol) || parsedOrigin.username || parsedOrigin.password) {
    throw new Error('Origin must be a public HTTP(S) URL without credentials.');
  }
} catch {
  throw new Error('VITE_SITE_ORIGIN is invalid. Use a public HTTP(S) origin, for example https://warihkarya.com.');
}

export const SITE_ORIGIN = parsedOrigin.origin;
