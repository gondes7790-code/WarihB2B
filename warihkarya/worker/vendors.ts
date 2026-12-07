import type { Env } from './types.ts';
import { json } from './auth.ts';
import { HTTP_URL, ID, SLUG, isUnique, log, now, readJson, textField, today, validDate } from './util.ts';

// Vendors hold facts only: no ratings, scores, or rankings. A price row without a source and a check date cannot be saved.
const PERIODS = ['month', 'year', 'one_time', 'custom'];
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
type Row = Record<string, unknown>;

function validateVendor(input: Row, partial: boolean) {
  const e: string[] = []; const v: Row = {};
  if (input.slug !== undefined || !partial) { if (typeof input.slug !== 'string' || !SLUG.test(input.slug) || input.slug.length > 80) e.push('slug must be lowercase letters, digits, and hyphens (max 80)'); else v.slug = input.slug; }
  textField(input, 'name', 120, true, partial, v, e); textField(input, 'summary', 600, false, partial, v, e);
  if (input.website_url !== undefined) { if (typeof input.website_url !== 'string' || (input.website_url !== '' && !HTTP_URL.test(input.website_url))) e.push('website_url must be an http(s) URL'); else v.website_url = input.website_url; }
  return e.length ? { ok: false as const, errors: e } : { ok: true as const, value: v };
}

function validatePricing(input: Row, partial: boolean) {
  const e: string[] = []; const v: Row = {};
  textField(input, 'plan_name', 100, true, partial, v, e); textField(input, 'unit', 60, false, partial, v, e); textField(input, 'notes', 400, false, partial, v, e);
  if (input.price_amount !== undefined) {
    if (input.price_amount === null) v.price_amount = null;
    else {
      const s = typeof input.price_amount === 'number' ? String(input.price_amount) : input.price_amount;
      if (typeof s !== 'string' || !AMOUNT.test(s)) e.push('price_amount must be a non-negative amount with up to 2 decimals, or null for a custom quote'); else v.price_amount = s;
    }
  }
  if (input.currency !== undefined || !partial) { if (typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency)) e.push('currency must be a 3-letter uppercase code'); else v.currency = input.currency; }
  if (input.billing_period !== undefined || !partial) { if (typeof input.billing_period !== 'string' || !PERIODS.includes(input.billing_period)) e.push(`billing_period must be one of ${PERIODS.join(', ')}`); else v.billing_period = input.billing_period; }
  if (input.source_url !== undefined || !partial) { if (typeof input.source_url !== 'string' || !HTTP_URL.test(input.source_url)) e.push('source_url is required and must be an http(s) URL'); else v.source_url = input.source_url; }
  if (input.verified_at !== undefined || !partial) { if (!validDate(input.verified_at)) e.push('verified_at is required (YYYY-MM-DD)'); else if (input.verified_at > today()) e.push('verified_at cannot be in the future'); else v.verified_at = input.verified_at; }
  return e.length ? { ok: false as const, errors: e } : { ok: true as const, value: v };
}

const getVendor = (env: Env, id: string) => env.DB.prepare('SELECT * FROM vendors WHERE id = ? AND deleted_at IS NULL').bind(id).first<Row>();
const pricingOf = async (env: Env, vendorId: string) => (await env.DB.prepare('SELECT * FROM vendor_pricing WHERE vendor_id = ? ORDER BY plan_name').bind(vendorId).all()).results;
const bad = (b: Row | null) => (b ? null : json({ error: 'bad_request', detail: 'JSON body required' }, 400));

export async function vendorAdmin(req: Request, env: Env, parts: string[], actor: string): Promise<Response> {
  const db = env.DB; const [, id, sub, pid] = parts;
  if (!id) {
    if (req.method === 'GET') return json({ items: (await db.prepare('SELECT id, slug, name, status, updated_at FROM vendors WHERE deleted_at IS NULL ORDER BY name LIMIT 500').all()).results });
    if (req.method === 'POST') {
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      const v = validateVendor(b!, false); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const nid = crypto.randomUUID();
      try { await db.prepare('INSERT INTO vendors (id, slug, name, website_url, summary) VALUES (?,?,?,?,?)').bind(nid, v.value.slug, v.value.name, v.value.website_url ?? '', v.value.summary ?? '').run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
      await log(db, actor, 'vendor.create', nid); return json({ ...(await getVendor(env, nid)), pricing: [] }, 201);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (!ID.test(id)) return json({ error: 'not_found' }, 404);
  const cur = await getVendor(env, id); if (!cur) return json({ error: 'not_found' }, 404);

  if (!sub) {
    if (req.method === 'GET') return json({ ...cur, pricing: await pricingOf(env, id) });
    if (req.method === 'PUT') {
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      const v = validateVendor(b!, true); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const n = { ...cur, ...v.value } as Row;
      if (cur.status === 'published' && (!String(n.summary).trim() || !n.website_url)) return json({ error: 'not_publishable', details: ['a published vendor needs summary and website_url'] }, 409);
      try { await db.prepare('UPDATE vendors SET slug=?, name=?, website_url=?, summary=?, updated_at=? WHERE id=?').bind(n.slug, n.name, n.website_url, n.summary, now(), id).run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
      await log(db, actor, 'vendor.update', id); return json({ ...(await getVendor(env, id)), pricing: await pricingOf(env, id) });
    }
    if (req.method === 'DELETE') { await db.prepare("UPDATE vendors SET deleted_at=?, status='draft', updated_at=? WHERE id=?").bind(now(), now(), id).run(); await log(db, actor, 'vendor.delete', id); return json({ ok: true }); }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (sub === 'status' && req.method === 'POST') {
    const b = await readJson(req); const to = b?.status;
    if (to !== 'draft' && to !== 'published') return json({ error: 'invalid', details: ['status must be draft or published'] }, 422);
    if (to === 'published') { const errs = []; if (!String(cur.summary).trim()) errs.push('summary is required'); if (!cur.website_url) errs.push('website_url is required'); if (errs.length) return json({ error: 'not_publishable', details: errs }, 409); }
    await db.prepare('UPDATE vendors SET status=?, updated_at=? WHERE id=?').bind(to, now(), id).run(); await log(db, actor, `vendor.status.${to}`, id);
    return json(await getVendor(env, id));
  }
  if (sub === 'pricing') {
    if (!pid) {
      if (req.method === 'GET') return json({ items: await pricingOf(env, id) });
      if (req.method === 'POST') {
        const b = await readJson(req); const nb = bad(b); if (nb) return nb;
        const v = validatePricing(b!, false); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
        const x = v.value; const nid = crypto.randomUUID();
        await db.prepare('INSERT INTO vendor_pricing (id, vendor_id, plan_name, price_amount, currency, billing_period, unit, notes, source_url, verified_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
          .bind(nid, id, x.plan_name, x.price_amount ?? null, x.currency, x.billing_period, x.unit ?? '', x.notes ?? '', x.source_url, x.verified_at).run();
        await db.prepare('UPDATE vendors SET updated_at=? WHERE id=?').bind(now(), id).run(); await log(db, actor, 'vendor.pricing.create', nid);
        return json(await db.prepare('SELECT * FROM vendor_pricing WHERE id = ?').bind(nid).first(), 201);
      }
      return json({ error: 'method_not_allowed' }, 405);
    }
    if (!ID.test(pid)) return json({ error: 'not_found' }, 404);
    const row = await db.prepare('SELECT * FROM vendor_pricing WHERE id = ? AND vendor_id = ?').bind(pid, id).first<Row>(); if (!row) return json({ error: 'not_found' }, 404);
    if (req.method === 'GET') return json(row);
    if (req.method === 'PUT') {
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      const v = validatePricing(b!, true); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const n = { ...row, ...v.value } as Row;
      await db.prepare('UPDATE vendor_pricing SET plan_name=?, price_amount=?, currency=?, billing_period=?, unit=?, notes=?, source_url=?, verified_at=?, updated_at=? WHERE id=?')
        .bind(n.plan_name, n.price_amount, n.currency, n.billing_period, n.unit, n.notes, n.source_url, n.verified_at, now(), pid).run();
      await db.prepare('UPDATE vendors SET updated_at=? WHERE id=?').bind(now(), id).run(); await log(db, actor, 'vendor.pricing.update', pid);
      return json(await db.prepare('SELECT * FROM vendor_pricing WHERE id = ?').bind(pid).first());
    }
    if (req.method === 'DELETE') { await db.prepare('DELETE FROM vendor_pricing WHERE id = ?').bind(pid).run(); await log(db, actor, 'vendor.pricing.delete', pid); return json({ ok: true }); }
    return json({ error: 'method_not_allowed' }, 405);
  }
  return json({ error: 'not_found' }, 404);
}

/** Published vendor with its priced plans (each with source and check date), or null. Shared by the JSON API and the HTML pages. */
export async function publicVendor(env: Env, slug: string) {
  const v = await env.DB.prepare("SELECT id, slug, name, summary, website_url FROM vendors WHERE slug = ? AND status = 'published' AND deleted_at IS NULL").bind(slug).first<Row>();
  if (!v) return null;
  const pricing = (await env.DB.prepare('SELECT plan_name, price_amount, currency, billing_period, unit, notes, source_url, verified_at FROM vendor_pricing WHERE vendor_id = ? ORDER BY plan_name').bind(v.id).all()).results as Row[];
  const { id: _omit, ...pub } = v; return { ...pub, pricing } as Row & { pricing: Row[] };
}
export async function publicVendors(env: Env) {
  return (await env.DB.prepare("SELECT slug, name, summary, website_url FROM vendors WHERE status = 'published' AND deleted_at IS NULL ORDER BY name LIMIT 500").all()).results as Row[];
}

/** Public read-only API: published vendors only, pricing always with its source and check date. */
export async function vendorPublic(env: Env, pathname: string): Promise<Response | null> {
  const m = pathname.match(/^\/api\/vendors(?:\/([a-z0-9-]{1,80}))?\/?$/); if (!m) return null;
  if (!m[1]) return json({ items: await publicVendors(env) });
  const v = await publicVendor(env, m[1]); return v ? json(v) : json({ error: 'not_found' }, 404);
}
