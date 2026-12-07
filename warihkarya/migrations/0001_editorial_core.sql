-- WarihKarya editorial core. There are no user/session tables: admin login is Cloudflare Access (see docs/DECISIONS.md, ADR-001).
PRAGMA foreign_keys = ON;

CREATE TABLE authors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO authors (id, name, bio) VALUES ('editorial-team', 'WarihKarya Editorial Team', '');

CREATE TABLE articles (
  id TEXT PRIMARY KEY,
  pillar TEXT NOT NULL CHECK (pillar IN ('software-reviews','cost-guides','templates-tools','industries')),
  slug TEXT NOT NULL CHECK (length(slug) BETWEEN 1 AND 80),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body_md TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published')),
  author_id TEXT NOT NULL DEFAULT 'editorial-team' REFERENCES authors(id),
  verified_at TEXT,                 -- date the facts were last re-checked (shown as "Updated")
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT,                  -- soft delete keeps the editorial trail
  UNIQUE (pillar, slug)
);
CREATE INDEX idx_articles_public ON articles (status, deleted_at, pillar, published_at DESC);

CREATE TABLE article_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  snapshot TEXT NOT NULL,           -- JSON of title, summary, body_md, seo fields, status
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_revisions_article ON article_revisions (article_id, id DESC);

CREATE TABLE activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
