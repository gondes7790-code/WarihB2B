-- WarihKarya milestone 5: first-party, aggregate visitor analytics. A day is a calendar date in Asia/Jakarta (YYYY-MM-DD).
-- No raw IP, raw user agent or cookie is ever stored. worker/analytics.ts repeats these statements (idempotent) so a deploy
-- without `d1 migrations apply` cannot break the admin; keep both in sync.
CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT PRIMARY KEY NOT NULL,
  pageviews INTEGER NOT NULL DEFAULT 0,
  visitors INTEGER NOT NULL DEFAULT 0,   -- estimated unique visitors for that day
  sessions INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analytics_pages_daily (
  day TEXT NOT NULL, path TEXT NOT NULL, pageviews INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);
CREATE TABLE IF NOT EXISTS analytics_sources_daily (
  day TEXT NOT NULL, source TEXT NOT NULL, host TEXT NOT NULL DEFAULT '', sessions INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, source, host)
);
CREATE TABLE IF NOT EXISTS analytics_devices_daily (
  day TEXT NOT NULL, device TEXT NOT NULL, visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, device)
);
CREATE TABLE IF NOT EXISTS analytics_countries_daily (
  day TEXT NOT NULL, country TEXT NOT NULL, visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country)
);
-- Short-lived dedup table: daily hash of (secret salt + date + IP + user agent). Not reversible, not linkable across days.
-- The daily cron deletes rows older than 2 days.
CREATE TABLE IF NOT EXISTS analytics_visitors_daily (
  day TEXT NOT NULL, vhash TEXT NOT NULL, last_ts INTEGER NOT NULL, last_path TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (day, vhash)
);
