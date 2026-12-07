import type { Article, D1, Pillar, Status } from './types.ts';
import { PILLARS, STATUSES } from './types.ts';
import { DATE, ID, SLUG, isUnique, log, now } from './util.ts';

export type Input = Partial<Pick<Article, 'pillar' | 'slug' | 'title' | 'summary' | 'body_md' | 'seo_title' | 'seo_description' | 'verified_at' | 'category_id' | 'industry_id' | 'author_id'>> & { tag_ids?: string[] };

export function validate(input: Input, partial: boolean): { ok: true; value: Input } | { ok: false; errors: string[] } {
  const e: string[] = []; const v: Input = {};
  const str = (k: keyof Input, max: number, required: boolean) => {
    if (input[k] === undefined) { if (required && !partial) e.push(`${k} is required`); return; }
    if (typeof input[k] !== 'string') { e.push(`${k} must be text`); return; }
    const s = (input[k] as string).trim();
    if (required && !s) e.push(`${k} is required`); else if (s.length > max) e.push(`${k} is too long (max ${max})`); else (v as Record<string, string>)[k] = s;
  };
  if (input.pillar !== undefined || !partial) { if (!PILLARS.includes(input.pillar as Pillar)) e.push('pillar is invalid'); else v.pillar = input.pillar; }
  if (input.slug !== undefined || !partial) { if (typeof input.slug !== 'string' || !SLUG.test(input.slug) || input.slug.length > 80) e.push('slug must be lowercase letters, digits, and hyphens (max 80)'); else v.slug = input.slug; }
  str('title', 160, true); str('summary', 400, false); str('body_md', 100_000, false); str('seo_title', 70, false); str('seo_description', 170, false);
  if (input.verified_at !== undefined && input.verified_at !== null) { if (typeof input.verified_at !== 'string' || !DATE.test(input.verified_at)) e.push('verified_at must be YYYY-MM-DD'); else v.verified_at = input.verified_at; }
  for (const k of ['category_id', 'industry_id'] as const) {
    if (input[k] === undefined) continue;
    if (input[k] === null) v[k] = null; else if (typeof input[k] !== 'string' || !ID.test(input[k] as string)) e.push(`${k} is invalid`); else v[k] = input[k];
  }
  if (input.author_id !== undefined) { if (typeof input.author_id !== 'string' || !ID.test(input.author_id)) e.push('author_id is invalid'); else v.author_id = input.author_id; }
  if (input.tag_ids !== undefined) {
    const t = input.tag_ids;
    if (!Array.isArray(t) || t.length > 10 || t.some((x) => typeof x !== 'string' || !ID.test(x)) || new Set(t).size !== t.length) e.push('tag_ids must be a list of up to 10 unique tag ids');
    else v.tag_ids = t;
  }
  return e.length ? { ok: false, errors: e } : { ok: true, value: v };
}

/** Rules a piece of content must meet before it can be published (guide section 4). */
export function publishErrors(a: Article): string[] {
  const e: string[] = [];
  if (!a.title.trim()) e.push('title is required');
  if (!a.slug) e.push('slug is required');
  if (!a.summary.trim()) e.push('summary is required');
  if (a.body_md.trim().length < 50) e.push('body must have at least 50 characters');
  if (!a.seo_description.trim()) e.push('seo_description is required');
  if (!a.verified_at) e.push('verified_at (date facts were last checked) is required');
  return e;
}

export const canMove = (from: Status, to: Status) =>
  STATUSES.includes(to) && ((from === 'draft' && to === 'in_review') || (from === 'in_review' && (to === 'published' || to === 'draft')) || (from === 'published' && to === 'draft') || (from === 'draft' && to === 'published'));

const snapshot = (a: Article, tag_ids: string[]) => JSON.stringify({ pillar: a.pillar, slug: a.slug, title: a.title, summary: a.summary, body_md: a.body_md, seo_title: a.seo_title, seo_description: a.seo_description, status: a.status, verified_at: a.verified_at, category_id: a.category_id, industry_id: a.industry_id, author_id: a.author_id, tag_ids });

export async function getById(db: D1, id: string) {
  return db.prepare('SELECT * FROM articles WHERE id = ? AND deleted_at IS NULL').bind(id).first<Article>();
}
export async function getPublished(db: D1, pillar: string, slug: string) {
  return db.prepare("SELECT * FROM articles WHERE pillar = ? AND slug = ? AND status = 'published' AND deleted_at IS NULL").bind(pillar, slug).first<Article>();
}
export async function listPublished(db: D1, pillar?: string) {
  const sql = "SELECT id, pillar, slug, title, summary, verified_at, published_at FROM articles WHERE status = 'published' AND deleted_at IS NULL" + (pillar ? ' AND pillar = ?' : '') + ' ORDER BY published_at DESC LIMIT 500';
  const st = db.prepare(sql); return (await (pillar ? st.bind(pillar) : st).all<Pick<Article, 'id' | 'pillar' | 'slug' | 'title' | 'summary' | 'verified_at' | 'published_at'>>()).results;
}
export async function listAdmin(db: D1, status?: string) {
  const sql = 'SELECT id, pillar, slug, title, status, verified_at, updated_at FROM articles WHERE deleted_at IS NULL' + (status ? ' AND status = ?' : '') + ' ORDER BY updated_at DESC LIMIT 500';
  const st = db.prepare(sql); return (await (status ? st.bind(status) : st).all()).results;
}

export async function tagIds(db: D1, articleId: string): Promise<string[]> {
  return (await db.prepare('SELECT tag_id FROM article_tags WHERE article_id = ? ORDER BY tag_id').bind(articleId).all<{ tag_id: string }>()).results.map((r) => r.tag_id);
}
export async function withTags(db: D1, a: Article) { return { ...a, tag_ids: await tagIds(db, a.id) }; }

async function revise(db: D1, a: Article, actor: string) {
  await db.prepare('INSERT INTO article_revisions (article_id, snapshot, actor) VALUES (?, ?, ?)').bind(a.id, snapshot(a, await tagIds(db, a.id)), actor).run();
}

const exists = async (db: D1, table: string, id: string) => !!(await db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).bind(id).first());
/** Every referenced category, industry, author, and tag must exist; returns human-readable errors. */
async function checkRefs(db: D1, v: Input): Promise<string[]> {
  const e: string[] = [];
  if (v.category_id && !(await exists(db, 'categories', v.category_id))) e.push('category_id does not exist');
  if (v.industry_id && !(await exists(db, 'industries', v.industry_id))) e.push('industry_id does not exist');
  if (v.author_id && !(await exists(db, 'authors', v.author_id))) e.push('author_id does not exist');
  if (v.tag_ids?.length) {
    const r = await db.prepare(`SELECT COUNT(*) AS c FROM tags WHERE id IN (${v.tag_ids.map(() => '?').join(',')})`).bind(...v.tag_ids).first<{ c: number }>();
    if (r?.c !== v.tag_ids.length) e.push('tag_ids contains an unknown tag');
  }
  return e;
}
async function setTags(db: D1, articleId: string, ids: string[]) {
  await db.batch([db.prepare('DELETE FROM article_tags WHERE article_id = ?').bind(articleId), ...ids.map((t) => db.prepare('INSERT INTO article_tags (article_id, tag_id) VALUES (?, ?)').bind(articleId, t))]);
}

export type Invalid = { invalid: string[] };
export async function create(db: D1, v: Input, actor: string): Promise<Article | 'duplicate' | Invalid> {
  const bad = await checkRefs(db, v); if (bad.length) return { invalid: bad };
  const id = crypto.randomUUID();
  try {
    await db.prepare('INSERT INTO articles (id, pillar, slug, title, summary, body_md, seo_title, seo_description, verified_at, category_id, industry_id, author_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, v.pillar, v.slug, v.title, v.summary ?? '', v.body_md ?? '', v.seo_title ?? '', v.seo_description ?? '', v.verified_at ?? null, v.category_id ?? null, v.industry_id ?? null, v.author_id ?? 'editorial-team').run();
  } catch (err) { if (isUnique(err)) return 'duplicate'; throw err; }
  if (v.tag_ids?.length) await setTags(db, id, v.tag_ids);
  const a = (await getById(db, id))!; await revise(db, a, actor); await log(db, actor, 'article.create', id); return a;
}

export async function update(db: D1, id: string, v: Input, actor: string): Promise<Article | 'duplicate' | Invalid | null> {
  const cur = await getById(db, id); if (!cur) return null;
  const bad = await checkRefs(db, v); if (bad.length) return { invalid: bad };
  const { tag_ids, ...fields } = v; const next = { ...cur, ...fields };
  try {
    await db.prepare('UPDATE articles SET pillar=?, slug=?, title=?, summary=?, body_md=?, seo_title=?, seo_description=?, verified_at=?, category_id=?, industry_id=?, author_id=?, updated_at=? WHERE id=?')
      .bind(next.pillar, next.slug, next.title, next.summary, next.body_md, next.seo_title, next.seo_description, next.verified_at, next.category_id, next.industry_id, next.author_id, now(), id).run();
  } catch (err) { if (isUnique(err)) return 'duplicate'; throw err; }
  if (tag_ids) await setTags(db, id, tag_ids);
  const a = (await getById(db, id))!; await revise(db, a, actor); await log(db, actor, 'article.update', id); return a;
}

export async function setStatus(db: D1, id: string, to: Status, actor: string): Promise<{ article: Article } | { error: string; details?: string[] } | null> {
  const cur = await getById(db, id); if (!cur) return null;
  if (!canMove(cur.status, to)) return { error: 'invalid_transition', details: [`${cur.status} -> ${to}`] };
  if (to === 'published') { const errs = publishErrors(cur); if (errs.length) return { error: 'not_publishable', details: errs }; }
  // Portable two-step (D1 positional-parameter reuse differs across drivers): set status first, then published_at.
  await db.prepare('UPDATE articles SET status=?, updated_at=? WHERE id=?').bind(to, now(), id).run();
  if (to === 'published') await db.prepare('UPDATE articles SET published_at = COALESCE(published_at, ?) WHERE id=?').bind(now(), id).run();
  const a = (await getById(db, id))!; await revise(db, a, actor); await log(db, actor, `article.status.${to}`, id); return { article: a };
}

export async function softDelete(db: D1, id: string, actor: string) {
  const cur = await getById(db, id); if (!cur) return false;
  await db.prepare('UPDATE articles SET deleted_at=?, status=\'draft\', updated_at=? WHERE id=?').bind(now(), now(), id).run();
  await log(db, actor, 'article.delete', id); return true;
}
export async function revisions(db: D1, id: string) {
  return (await db.prepare('SELECT id, actor, created_at, snapshot FROM article_revisions WHERE article_id = ? ORDER BY id DESC LIMIT 100').bind(id).all()).results;
}
