-- WarihKarya milestone 2: taxonomy, vendors + sourced pricing, media (R2 metadata).
PRAGMA foreign_keys = ON;

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 80),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 80),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE industries (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 80),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Nullable references (SQLite requires a NULL default when adding a REFERENCES column).
ALTER TABLE articles ADD COLUMN category_id TEXT REFERENCES categories(id);
ALTER TABLE articles ADD COLUMN industry_id TEXT REFERENCES industries(id);
CREATE INDEX idx_articles_category ON articles (category_id);
CREATE INDEX idx_articles_industry ON articles (industry_id);

CREATE TABLE article_tags (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);
CREATE INDEX idx_article_tags_tag ON article_tags (tag_id);

-- Vendors carry no ratings or scores. Every price row must name its source and the date it was checked.
CREATE TABLE vendors (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 80),
  name TEXT NOT NULL,
  website_url TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_vendors_public ON vendors (status, deleted_at, name);

CREATE TABLE vendor_pricing (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL,
  price_amount TEXT,                -- exact decimal text (no floats); NULL = custom quote / contact sales
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  billing_period TEXT NOT NULL CHECK (billing_period IN ('month','year','one_time','custom')),
  unit TEXT NOT NULL DEFAULT '',    -- e.g. "per user"
  notes TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL,         -- where the price was read
  verified_at TEXT NOT NULL,        -- YYYY-MM-DD the price was last checked
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_pricing_vendor ON vendor_pricing (vendor_id, plan_name);

-- Metadata for files stored in R2 (binding MEDIA). SVG is deliberately not allowed (script risk).
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
  size INTEGER NOT NULL,
  alt TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_media_live ON media (deleted_at, created_at DESC);
