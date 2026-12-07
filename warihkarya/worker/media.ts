import type { Env } from './types.ts';
import { json } from './auth.ts';
import { ID, log, now, readJson, textField } from './util.ts';

const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** The declared Content-Type must match the file's real signature; SVG and anything else is refused. */
export function sniff(b: Uint8Array): string | null {
  const at = (o: number, s: number[]) => s.every((x, i) => b[o + i] === x);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}
const cleanName = (s: string | null) => (s || 'image').split(/[\\/]/).pop()!.replace(/[^\w. -]/g, '').trim().slice(0, 100) || 'image';

export async function mediaAdmin(req: Request, env: Env, parts: string[], actor: string): Promise<Response> {
  const db = env.DB; const id = parts[1];
  if (parts.length > 2) return json({ error: 'not_found' }, 404);
  if (!id) {
    if (req.method === 'GET') return json({ items: (await db.prepare('SELECT id, filename, content_type, size, alt, created_at FROM media WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200').all()).results.map((r) => ({ ...(r as object), url: mediaUrl(r as { id: string; content_type: string }) })) });
    if (req.method === 'POST') {
      if (!env.MEDIA) return json({ error: 'storage_not_configured' }, 503);
      const type = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
      if (!EXT[type]) return json({ error: 'unsupported_type', detail: 'Use image/png, image/jpeg, or image/webp' }, 415);
      const len = Number(req.headers.get('Content-Length'));
      if (!Number.isFinite(len) || len <= 0) return json({ error: 'length_required' }, 411);
      if (len > MAX_BYTES) return json({ error: 'too_large', detail: 'Max 5 MB' }, 413);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return json({ error: 'too_large', detail: 'Max 5 MB' }, 413);
      if (sniff(bytes) !== type) return json({ error: 'content_mismatch', detail: 'File content does not match its Content-Type' }, 415);
      const q = new URL(req.url).searchParams; const alt = (q.get('alt') || '').trim();
      if (alt.length > 200) return json({ error: 'invalid', details: ['alt is too long (max 200)'] }, 422);
      const nid = crypto.randomUUID(); const key = `media/${nid}.${EXT[type]}`;
      await env.MEDIA.put(key, bytes.buffer as ArrayBuffer, { httpMetadata: { contentType: type } });
      try { await db.prepare('INSERT INTO media (id, object_key, filename, content_type, size, alt, created_by) VALUES (?,?,?,?,?,?,?)').bind(nid, key, cleanName(q.get('filename')), type, bytes.byteLength, alt, actor).run(); }
      catch (err) { await env.MEDIA.delete(key).catch(() => {}); throw err; }
      await log(db, actor, 'media.upload', nid);
      return json({ id: nid, url: `/${key}`, content_type: type, size: bytes.byteLength, alt, markdown: `![${alt.replace(/[\[\]]/g, '')}](/${key})` }, 201);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (!ID.test(id)) return json({ error: 'not_found' }, 404);
  const cur = await db.prepare('SELECT * FROM media WHERE id = ? AND deleted_at IS NULL').bind(id).first<{ id: string; object_key: string; content_type: string; alt: string }>();
  if (!cur) return json({ error: 'not_found' }, 404);
  if (req.method === 'GET') return json({ ...cur, url: mediaUrl(cur) });
  if (req.method === 'PUT') {
    const b = await readJson(req); if (!b) return json({ error: 'bad_request', detail: 'JSON body required' }, 400);
    const v: Record<string, unknown> = {}; const e: string[] = []; textField(b, 'alt', 200, false, true, v, e);
    if (e.length) return json({ error: 'invalid', details: e }, 422);
    await db.prepare('UPDATE media SET alt = ? WHERE id = ?').bind(v.alt ?? cur.alt, id).run(); await log(db, actor, 'media.update', id);
    return json({ ok: true });
  }
  if (req.method === 'DELETE') {
    // Refuse while a live article still embeds the file, so published pages never show a broken image.
    const used = await db.prepare("SELECT COUNT(*) AS c FROM articles WHERE deleted_at IS NULL AND instr(body_md, ?) > 0").bind(`/${cur.object_key}`).first<{ c: number }>();
    if (used && used.c > 0) return json({ error: 'in_use', detail: 'Embedded in a live article; remove it there first' }, 409);
    await db.prepare('UPDATE media SET deleted_at = ? WHERE id = ?').bind(now(), id).run();
    await env.MEDIA?.delete(cur.object_key).catch(() => {}); await log(db, actor, 'media.delete', id);
    return json({ ok: true });
  }
  return json({ error: 'method_not_allowed' }, 405);
}
const mediaUrl = (r: { id: string; content_type: string }) => `/media/${r.id}.${EXT[r.content_type]}`;

/** Public file serving. D1 is the source of truth, so a deleted file stops being served at once. */
export async function mediaPublic(env: Env, pathname: string): Promise<Response | null> {
  const m = pathname.match(/^\/media\/([0-9a-f-]{36})\.(png|jpg|webp)$/); if (!m) return null;
  const row = await env.DB.prepare('SELECT object_key, content_type FROM media WHERE id = ? AND deleted_at IS NULL').bind(m[1]).first<{ object_key: string; content_type: string }>();
  if (!row || EXT[row.content_type] !== m[2] || !env.MEDIA) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(row.object_key); if (!obj || !obj.body) return new Response('Not found', { status: 404 });
  return new Response(obj.body, { headers: { 'Content-Type': row.content_type, 'Cache-Control': 'public, max-age=31536000, immutable', ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}) } });
}
