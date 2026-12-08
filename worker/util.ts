import type { D1 } from './types.ts';

export const ID = /^[\w-]{8,64}$/;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const HTTP_URL = /^https?:\/\/[^\s"'<>`\\]{3,300}$/;
export const now = () => new Date().toISOString();
export const today = () => now().slice(0, 10);
export const isUnique = (e: unknown) => /UNIQUE/i.test(String(e));

export async function log(db: D1, actor: string, action: string, target: string) {
  await db.prepare('INSERT INTO activity_logs (actor, action, target) VALUES (?, ?, ?)').bind(actor, action, target).run();
}

/** Reads a small JSON object body. Returns null for a wrong content type, an oversized body, or non-object JSON. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get('Content-Type') || '').includes('application/json')) return null;
  const text = await req.text(); if (text.length > 200_000) return null;
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** Shared text-field validator: trims, enforces max length, and (for create) required. */
export function textField(input: Record<string, unknown>, k: string, max: number, required: boolean, partial: boolean, out: Record<string, unknown>, errs: string[]) {
  const v = input[k];
  if (v === undefined) { if (required && !partial) errs.push(`${k} is required`); return; }
  if (typeof v !== 'string') { errs.push(`${k} must be text`); return; }
  const s = v.trim();
  if (required && !s) errs.push(`${k} is required`);
  else if (s.length > max) errs.push(`${k} is too long (max ${max})`);
  else out[k] = s;
}

// Round-trip check: V8 rolls impossible days (e.g. 2026-02-31) over to the next month instead of rejecting them.
export const validDate = (s: unknown): s is string => {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
