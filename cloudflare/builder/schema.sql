CREATE TABLE IF NOT EXISTS cms_builder_items (
  key TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('site','page')),
  draft_json TEXT CHECK(draft_json IS NULL OR json_valid(draft_json)),
  published_json TEXT CHECK(published_json IS NULL OR json_valid(published_json)),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  CHECK(draft_json IS NOT NULL OR published_json IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS cms_builder_history (
  item_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  published_json TEXT NOT NULL CHECK(json_valid(published_json)),
  published_at INTEGER NOT NULL,
  PRIMARY KEY(item_key,revision)
);
CREATE TABLE IF NOT EXISTS cms_pageviews_daily (
  day TEXT PRIMARY KEY NOT NULL,
  views INTEGER NOT NULL CHECK(views BETWEEN 0 AND 20000)
);
CREATE TABLE IF NOT EXISTS cms_builder_settings (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  paused INTEGER NOT NULL DEFAULT 1 CHECK(paused IN (0,1)),
  analytics_enabled INTEGER NOT NULL DEFAULT 1 CHECK(analytics_enabled IN (0,1))
);
INSERT OR IGNORE INTO cms_builder_settings(singleton) VALUES(1);
CREATE TABLE IF NOT EXISTS cms_builder_media (
 id TEXT PRIMARY KEY NOT NULL,
 ext TEXT NOT NULL CHECK(ext IN ('jpg','png','webp','gif')),
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp','image/gif')),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 16 AND 3145728),
 label TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('reserved','ready','published')),
 created_at INTEGER NOT NULL,
 day TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS cms_builder_legacy_route_unique ON cms_builder_items(json_extract(published_json,'$.route')) WHERE kind='page' AND published_json IS NOT NULL AND json_extract(published_json,'$.route') IS NOT NULL AND json_extract(published_json,'$.route')<>'';
