import type { Env } from './types.ts';
import { json } from './auth.ts';
import { HTTP_URL, ID, SLUG, isUnique, log, now, readJson, textField, today, validDate } from './util.ts';

// Comparisons hold facts only. A cell (one product x one criterion) cannot be saved without a source URL and a check date.
// A comparison can be published only when its table is complete and every product is a published vendor.
type Row = Record<string, unknown>;
const MAX_ITEMS = 6; const MAX_CRITERIA = 15;

function validate(input: Row, partial: boolean) {
  const e: string[] = []; const v: Row = {};
  if (input.slug !== undefined || !partial) { if (typeof input.slug !== 'string' || !SLUG.test(input.slug) || input.slug.length > 80) e.push('slug must be lowercase letters, digits, and hyphens (max 80)'); else v.slug = input.slug; }
  textField(input, 'title', 160, true, partial, v, e); textField(input, 'summary', 600, false, partial, v, e); textField(input, 'methodology', 2000, false, partial, v, e);
  return e.length ? { ok: false as const, errors: e } : { ok: true as const, value: v };
}

const getCmp = (env: Env, id: string) => env.DB.prepare('SELECT * FROM comparisons WHERE id = ? AND deleted_at IS NULL').bind(id).first<Row>();
const bad = (b: Row | null) => (b ? null : json({ error: 'bad_request', detail: 'JSON body required' }, 400));

type Detail = Row & { criteria: Row[]; items: Row[]; cells: Row[] };
async function detail(env: Env, id: string): Promise<Detail | null> {
  const c = await getCmp(env, id); if (!c) return null; const db = env.DB;
  const criteria = (await db.prepare('SELECT id, label, position FROM comparison_criteria WHERE comparison_id = ? ORDER BY position').bind(id).all()).results;
  const items = (await db.prepare('SELECT i.id, i.vendor_id, i.position, v.slug AS vendor_slug, v.name AS vendor_name, v.status AS vendor_status FROM comparison_items i JOIN vendors v ON v.id = i.vendor_id WHERE i.comparison_id = ? ORDER BY i.position').bind(id).all()).results;
  const cells = (await db.prepare('SELECT k.item_id, k.criterion_id, k.value, k.source_url, k.verified_at FROM comparison_cells k JOIN comparison_items i ON i.id = k.item_id WHERE i.comparison_id = ?').bind(id).all()).results;
  return { ...c, criteria: criteria as Row[], items: items as Row[], cells: cells as Row[] };
}

async function readiness(env: Env, c: Row) {
  const d = await detail(env, String(c.id)); const errs: string[] = []; if (!d) return ['not found'];
  if (!String(d.summary).trim()) errs.push('summary is required'); if (!String(d.methodology).trim()) errs.push('methodology is required');
  if (d.items.length < 2) errs.push('at least 2 products are required'); if (!d.criteria.length) errs.push('at least 1 criterion is required');
  for (const it of d.items as Row[]) if (it.vendor_status !== 'published') errs.push(`${it.vendor_name} must be a published vendor`);
  if (d.cells.length !== d.items.length * d.criteria.length) errs.push('every product needs a sourced value for every criterion');
  return errs;
}

export async function comparisonAdmin(req: Request, env: Env, parts: string[], actor: string): Promise<Response> {
  const db = env.DB; const [, id, sub, sid] = parts;
  if (!id) {
    if (req.method === 'GET') return json({ items: (await db.prepare('SELECT id, slug, title, status, updated_at FROM comparisons WHERE deleted_at IS NULL ORDER BY title LIMIT 500').all()).results });
    if (req.method === 'POST') {
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      const v = validate(b!, false); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const nid = crypto.randomUUID();
      try { await db.prepare('INSERT INTO comparisons (id, slug, title, summary, methodology) VALUES (?,?,?,?,?)').bind(nid, v.value.slug, v.value.title, v.value.summary ?? '', v.value.methodology ?? '').run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
      await log(db, actor, 'comparison.create', nid); return json(await detail(env, nid), 201);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (!ID.test(id)) return json({ error: 'not_found' }, 404);
  const cur = await getCmp(env, id); if (!cur) return json({ error: 'not_found' }, 404);
  const touch = () => db.prepare('UPDATE comparisons SET updated_at=? WHERE id=?').bind(now(), id).run();

  if (!sub) {
    if (req.method === 'GET') return json(await detail(env, id));
    if (req.method === 'PUT') {
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      const v = validate(b!, true); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const n = { ...cur, ...v.value } as Row;
      if (cur.status === 'published' && (!String(n.summary).trim() || !String(n.methodology).trim())) return json({ error: 'not_publishable', details: ['a published comparison needs summary and methodology'] }, 409);
      try { await db.prepare('UPDATE comparisons SET slug=?, title=?, summary=?, methodology=?, updated_at=? WHERE id=?').bind(n.slug, n.title, n.summary, n.methodology, now(), id).run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
      await log(db, actor, 'comparison.update', id); return json(await detail(env, id));
    }
    if (req.method === 'DELETE') { await db.prepare("UPDATE comparisons SET deleted_at=?, status='draft', updated_at=? WHERE id=?").bind(now(), now(), id).run(); await log(db, actor, 'comparison.delete', id); return json({ ok: true }); }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (sub === 'status' && req.method === 'POST') {
    const b = await readJson(req); const to = b?.status;
    if (to !== 'draft' && to !== 'published') return json({ error: 'invalid', details: ['status must be draft or published'] }, 422);
    if (to === 'published') { const errs = await readiness(env, cur); if (errs.length) return json({ error: 'not_publishable', details: errs }, 409); }
    await db.prepare('UPDATE comparisons SET status=?, updated_at=? WHERE id=?').bind(to, now(), id).run(); await log(db, actor, `comparison.status.${to}`, id);
    return json(await detail(env, id));
  }
  // Structure changes could break a complete table, so a published comparison must go back to draft first.
  const locked = () => json({ error: 'unpublish_first', detail: 'change the structure of a published comparison only after setting it back to draft' }, 409);
  if (sub === 'criteria') {
    if (req.method === 'POST') {
      if (cur.status === 'published') return locked();
      const b = await readJson(req); const nb = bad(b); if (nb) return nb; const o: Row = {}; const e: string[] = []; textField(b!, 'label', 80, true, false, o, e);
      if (e.length) return json({ error: 'invalid', details: e }, 422);
      const c = await db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(position),0) AS m FROM comparison_criteria WHERE comparison_id = ?').bind(id).first<{ n: number; m: number }>();
      if ((c?.n ?? 0) >= MAX_CRITERIA) return json({ error: 'invalid', details: [`at most ${MAX_CRITERIA} criteria`] }, 422);
      const nid = crypto.randomUUID();
      try { await db.prepare('INSERT INTO comparison_criteria (id, comparison_id, label, position) VALUES (?,?,?,?)').bind(nid, id, o.label, (c?.m ?? 0) + 1).run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_label' }, 409); throw err; }
      await touch(); await log(db, actor, 'comparison.criterion.add', nid); return json(await detail(env, id), 201);
    }
    if (req.method === 'DELETE' && sid && ID.test(sid)) {
      if (cur.status === 'published') return locked();
      const r = await db.prepare('DELETE FROM comparison_criteria WHERE id = ? AND comparison_id = ?').bind(sid, id).run(); if (!r.meta?.changes) return json({ error: 'not_found' }, 404);
      await touch(); await log(db, actor, 'comparison.criterion.delete', sid); return json(await detail(env, id));
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (sub === 'items') {
    if (req.method === 'POST') {
      if (cur.status === 'published') return locked();
      const b = await readJson(req); const nb = bad(b); if (nb) return nb;
      if (typeof b!.vendor_id !== 'string' || !ID.test(b!.vendor_id)) return json({ error: 'invalid', details: ['vendor_id is required'] }, 422);
      const ven = await db.prepare('SELECT id FROM vendors WHERE id = ? AND deleted_at IS NULL').bind(b!.vendor_id).first(); if (!ven) return json({ error: 'invalid', details: ['vendor does not exist'] }, 422);
      const c = await db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(position),0) AS m FROM comparison_items WHERE comparison_id = ?').bind(id).first<{ n: number; m: number }>();
      if ((c?.n ?? 0) >= MAX_ITEMS) return json({ error: 'invalid', details: [`at most ${MAX_ITEMS} products`] }, 422);
      const nid = crypto.randomUUID();
      try { await db.prepare('INSERT INTO comparison_items (id, comparison_id, vendor_id, position) VALUES (?,?,?,?)').bind(nid, id, b!.vendor_id, (c?.m ?? 0) + 1).run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_vendor' }, 409); throw err; }
      await touch(); await log(db, actor, 'comparison.item.add', nid); return json(await detail(env, id), 201);
    }
    if (req.method === 'DELETE' && sid && ID.test(sid)) {
      if (cur.status === 'published') return locked();
      const r = await db.prepare('DELETE FROM comparison_items WHERE id = ? AND comparison_id = ?').bind(sid, id).run(); if (!r.meta?.changes) return json({ error: 'not_found' }, 404);
      await touch(); await log(db, actor, 'comparison.item.delete', sid); return json(await detail(env, id));
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (sub === 'cells' && req.method === 'PUT') {
    const b = await readJson(req); const nb = bad(b); if (nb) return nb; const e: string[] = []; const o: Row = {};
    textField(b!, 'value', 300, true, false, o, e);
    if (typeof b!.source_url !== 'string' || !HTTP_URL.test(b!.source_url)) e.push('source_url is required and must be an http(s) URL');
    if (!validDate(b!.verified_at)) e.push('verified_at is required (YYYY-MM-DD)'); else if ((b!.verified_at as string) > today()) e.push('verified_at cannot be in the future');
    if (typeof b!.item_id !== 'string' || typeof b!.criterion_id !== 'string') e.push('item_id and criterion_id are required');
    if (e.length) return json({ error: 'invalid', details: e }, 422);
    const ok = await db.prepare('SELECT 1 AS ok FROM comparison_items i, comparison_criteria c WHERE i.id = ? AND i.comparison_id = ? AND c.id = ? AND c.comparison_id = ?').bind(b!.item_id, id, b!.criterion_id, id).first();
    if (!ok) return json({ error: 'invalid', details: ['item_id and criterion_id must belong to this comparison'] }, 422);
    await db.prepare("INSERT INTO comparison_cells (item_id, criterion_id, value, source_url, verified_at) VALUES (?,?,?,?,?) ON CONFLICT(item_id, criterion_id) DO UPDATE SET value=excluded.value, source_url=excluded.source_url, verified_at=excluded.verified_at, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')")
      .bind(b!.item_id, b!.criterion_id, o.value, b!.source_url, b!.verified_at).run();
    await touch(); await log(db, actor, 'comparison.cell.set', `${b!.item_id}:${b!.criterion_id}`); return json(await detail(env, id));
  }
  return json({ error: 'not_found' }, 404);
}

export const COMPARISON_DISCLAIMER = 'Facts were read from the linked sources on the dates shown and can change. Verify with the vendor before buying.';
/** Published comparison whose products are all still published vendors, or null. "checked_at" is the OLDEST cell date. */
export async function publicComparison(env: Env, slug: string) {
  const c = await env.DB.prepare("SELECT id FROM comparisons WHERE slug = ? AND status = 'published' AND deleted_at IS NULL").bind(slug).first<Row>();
  const d = c ? await detail(env, String(c.id)) : null;
  if (!d || d.items.some((i) => i.vendor_status !== 'published')) return null;
  const dates = d.cells.map((k) => String(k.verified_at)).sort();
  return {
    slug: String(d.slug), title: String(d.title), summary: String(d.summary), methodology: String(d.methodology), updated_at: String(d.updated_at), checked_at: dates[0] ?? null, disclaimer: COMPARISON_DISCLAIMER,
    criteria: d.criteria.map((k) => String(k.label)),
    products: d.items.map((i) => ({
      slug: String(i.vendor_slug), name: String(i.vendor_name),
      cells: d.criteria.map((k) => { const x = d.cells.find((y) => y.item_id === i.id && y.criterion_id === k.id)!; return { criterion: String(k.label), value: String(x.value), source_url: String(x.source_url), verified_at: String(x.verified_at) }; }),
    })),
  };
}
export async function publicComparisons(env: Env) {
  return (await env.DB.prepare("SELECT slug, title, summary FROM comparisons WHERE status = 'published' AND deleted_at IS NULL ORDER BY title LIMIT 500").all()).results as Row[];
}

/** Public read-only API for comparisons. */
export async function comparisonPublic(env: Env, pathname: string): Promise<Response | null> {
  const m = pathname.match(/^\/api\/comparisons(?:\/([a-z0-9-]{1,80}))?\/?$/); if (!m) return null;
  if (!m[1]) return json({ items: await publicComparisons(env) });
  const c = await publicComparison(env, m[1]); return c ? json(c) : json({ error: 'not_found' }, 404);
}
