-- Additive; no existing page, registration, media or CMS document is changed.
CREATE TABLE IF NOT EXISTS cms_original_content (
  key TEXT PRIMARY KEY NOT NULL,
  draft_json TEXT CHECK(draft_json IS NULL OR json_valid(draft_json)),
  published_json TEXT CHECK(published_json IS NULL OR json_valid(published_json)),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  CHECK(draft_json IS NOT NULL OR published_json IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS cms_original_history (
  item_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  published_json TEXT NOT NULL CHECK(json_valid(published_json)),
  published_at INTEGER NOT NULL,
  PRIMARY KEY(item_key,revision)
);
