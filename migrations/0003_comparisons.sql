-- WarihKarya milestone 3: sourced comparisons. No ratings or scores: every table cell is a fact with its own source and check date.
PRAGMA foreign_keys = ON;

CREATE TABLE comparisons (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 80),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  methodology TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);
CREATE INDEX idx_comparisons_public ON comparisons (status, deleted_at, title);

CREATE TABLE comparison_criteria (
  id TEXT PRIMARY KEY,
  comparison_id TEXT NOT NULL REFERENCES comparisons(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  UNIQUE (comparison_id, label)
);
CREATE INDEX idx_criteria_comparison ON comparison_criteria (comparison_id, position);

CREATE TABLE comparison_items (
  id TEXT PRIMARY KEY,
  comparison_id TEXT NOT NULL REFERENCES comparisons(id) ON DELETE CASCADE,
  vendor_id TEXT NOT NULL REFERENCES vendors(id),
  position INTEGER NOT NULL,
  UNIQUE (comparison_id, vendor_id)
);
CREATE INDEX idx_items_comparison ON comparison_items (comparison_id, position);
CREATE INDEX idx_items_vendor ON comparison_items (vendor_id);

CREATE TABLE comparison_cells (
  item_id TEXT NOT NULL REFERENCES comparison_items(id) ON DELETE CASCADE,
  criterion_id TEXT NOT NULL REFERENCES comparison_criteria(id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (length(value) BETWEEN 1 AND 300),
  source_url TEXT NOT NULL CHECK (source_url LIKE 'http%'),
  verified_at TEXT NOT NULL CHECK (verified_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (item_id, criterion_id)
);
