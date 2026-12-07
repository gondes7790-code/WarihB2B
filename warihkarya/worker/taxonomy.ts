import type { Env } from './types.ts';
import { json } from './auth.ts';
import { ID, SLUG, isUnique, log, readJson, textField } from './util.ts';

// One generic CRUD for the four small lookup tables. Table and column names come from this constant, never from input.
export const KINDS = ['categories', 'tags', 'industries', 'authors'] as const;
export type Kind = typeof KINDS[number];
const CFG: Record<Kind, { table: string; fk?: string; cols: string[] }> = {
  categories: { table: 'categories', fk: 'category_id', cols: ['slug', 'name', 'description'] },
  tags: { table: 'tags', cols: ['slug', 'name', 'description'] },
  industries: { table: 'industries', fk: 'industry_id', cols: ['slug', 'name', 'description'] },
  authors: { table: 'authors', fk: 'author_id', cols: ['name', 'bio'] },
};
export const DEFAULT_AUTHOR = 'editorial-team';

function validate(kind: Kind, input: Record<string, unknown>, partial: boolean) {
  const e: string[] = []; const v: Record<string, unknown> = {};
  if (kind === 'authors') { textField(input, 'name', 100, true, partial, v, e); textField(input, 'bio', 1000, false, partial, v, e); }
  else {
    if (input.slug !== undefined || !partial) { if (typeof input.slug !== 'string' || !SLUG.test(input.slug) || input.slug.length > 80) e.push('slug must be lowercase letters, digits, and hyphens (max 80)'); else v.slug = input.slug; }
    textField(input, 'name', 80, true, partial, v, e); textField(input, 'description', 400, false, partial, v, e);
  }
  return e.length ? { ok: false as const, errors: e } : { ok: true as const, value: v };
}

async function remove(env: Env, kind: Kind, id: string, actor: string): Promise<'ok' | 'not_found' | 'in_use' | 'protected'> {
  const { table, fk } = CFG[kind]; const db = env.DB;
  if (!(await db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).bind(id).first())) return 'not_found';
  if (kind === 'authors' && id === DEFAULT_AUTHOR) return 'protected';
  const fix = [];
  if (fk) {
    const live = await db.prepare(`SELECT COUNT(*) AS c FROM articles WHERE ${fk} = ? AND deleted_at IS NULL`).bind(id).first<{ c: number }>();
    if (live && live.c > 0) return 'in_use';
    // Soft-deleted articles keep the audit trail; detach them (authors fall back to the default author) so the foreign key lets go.
    fix.push(kind === 'authors' ? db.prepare(`UPDATE articles SET author_id = ? WHERE author_id = ?`).bind(DEFAULT_AUTHOR, id) : db.prepare(`UPDATE articles SET ${fk} = NULL WHERE ${fk} = ?`).bind(id));
  }
  await db.batch([...fix, db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id)]);
  await log(db, actor, `${kind}.delete`, id); return 'ok';
}

export async function taxonomyRoute(req: Request, env: Env, kind: Kind, parts: string[], actor: string): Promise<Response> {
  const { table, cols } = CFG[kind]; const db = env.DB; const id = parts[1];
  if (parts.length > 2) return json({ error: 'not_found' }, 404);

  if (!id) {
    if (req.method === 'GET') return json({ items: (await db.prepare(`SELECT * FROM ${table} ORDER BY name LIMIT 500`).all()).results });
    if (req.method === 'POST') {
      const b = await readJson(req); if (!b) return json({ error: 'bad_request', detail: 'JSON body required' }, 400);
      const v = validate(kind, b, false); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
      const row = Object.fromEntries(cols.map((c) => [c, v.value[c] ?? ''])); const newId = crypto.randomUUID();
      try { await db.prepare(`INSERT INTO ${table} (id, ${cols.join(', ')}) VALUES (?${', ?'.repeat(cols.length)})`).bind(newId, ...cols.map((c) => row[c])).run(); }
      catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
      await log(db, actor, `${kind}.create`, newId);
      return json(await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(newId).first(), 201);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (!ID.test(id)) return json({ error: 'not_found' }, 404);
  const cur = await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();

  if (req.method === 'GET') return cur ? json(cur) : json({ error: 'not_found' }, 404);
  if (req.method === 'PUT') {
    if (!cur) return json({ error: 'not_found' }, 404);
    const b = await readJson(req); if (!b) return json({ error: 'bad_request', detail: 'JSON body required' }, 400);
    const v = validate(kind, b, true); if (!v.ok) return json({ error: 'invalid', details: v.errors }, 422);
    const next = { ...cur, ...v.value };
    try { await db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => next[c]), id).run(); }
    catch (err) { if (isUnique(err)) return json({ error: 'duplicate_slug' }, 409); throw err; }
    await log(db, actor, `${kind}.update`, id);
    return json(await db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first());
  }
  if (req.method === 'DELETE') {
    const r = await remove(env, kind, id, actor);
    return r === 'ok' ? json({ ok: true }) : r === 'not_found' ? json({ error: 'not_found' }, 404) : json({ error: r, detail: r === 'in_use' ? 'Used by live articles; reassign them first' : 'The default author cannot be deleted' }, 409);
  }
  return json({ error: 'method_not_allowed' }, 405);
}
