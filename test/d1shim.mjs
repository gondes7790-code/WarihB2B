// D1-compatible shim over node:sqlite so the Worker data layer is tested against real SQL (the real migration file).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function makeD1(migrationFiles = ['migrations/0001_editorial_core.sql', 'migrations/0002_taxonomy_vendors_media.sql', 'migrations/0003_comparisons.sql', 'migrations/0004_analytics.sql']) {
  const db = new DatabaseSync(':memory:');
  for (const f of migrationFiles) db.exec(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...v) => stmt(sql, v),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())), raw: db };
}
