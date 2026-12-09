// Minimal structural types so the code typechecks without @cloudflare/workers-types.
export interface D1Result<T = unknown> { results: T[]; meta?: { changes?: number; last_row_id?: number } }
export interface D1Stmt { bind(...v: unknown[]): D1Stmt; first<T = unknown>(): Promise<T | null>; all<T = unknown>(): Promise<D1Result<T>>; run(): Promise<D1Result> }
export interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<D1Result[]> }
export interface R2Obj { body: ReadableStream | null; httpEtag?: string }
export interface R2 {
  put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2Obj | null>;
  delete(key: string): Promise<void>;
}
export interface Env {
  DB: D1;
  MEDIA?: R2;                // R2 bucket for uploaded images
  ASSETS?: { fetch(req: Request | string): Promise<Response> };
  SITE_ORIGIN: string;       // e.g. https://warihkarya.com
  ADMIN_EMAIL: string;       // the single allowed administrator (server-side allowlist)
  ACCESS_TEAM_DOMAIN: string; // Cloudflare Zero Trust team domain, e.g. myteam.cloudflareaccess.com
  ACCESS_AUD: string;         // Audience (AUD) tag of the Access application that protects the admin paths
  RATE_LIMITER_ADMIN?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  RATE_LIMITER_PUBLIC?: { limit(o: { key: string }): Promise<{ success: boolean }> }; // optional, public search
  RATE_LIMITER_COLLECT?: { limit(o: { key: string }): Promise<{ success: boolean }> }; // analytics beacon
  ANALYTICS_SALT?: string;    // secret, >= 32 random chars: salt of the daily visitor hash. Without it nothing is measured
  CSP_REPORT_ONLY?: string;
}
export type Session = { email: string };
/** Resolves the authenticated admin for a request (Cloudflare Access JWT), or null. Injected so tests can stub it. */
export type SessionResolver = (req: Request, env: Env) => Promise<Session | null>;
export const PILLARS = ['software-reviews', 'cost-guides', 'templates-tools', 'industries'] as const;
export type Pillar = typeof PILLARS[number];
export const STATUSES = ['draft', 'in_review', 'published'] as const;
export type Status = typeof STATUSES[number];
export type Article = {
  id: string; pillar: Pillar; slug: string; title: string; summary: string; body_md: string; seo_title: string; seo_description: string;
  status: Status; author_id: string; category_id: string | null; industry_id: string | null; verified_at: string | null; published_at: string | null; created_at: string; updated_at: string; deleted_at: string | null;
};
