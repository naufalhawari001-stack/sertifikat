CREATE TABLE IF NOT EXISTS cms_documents (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  published_json TEXT CHECK(published_json IS NULL OR json_valid(published_json)),
  draft_json TEXT CHECK(draft_json IS NULL OR json_valid(draft_json)),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  CHECK(published_json IS NOT NULL OR draft_json IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS cms_type_idx ON cms_documents(type, updated_at DESC, id);
CREATE TABLE IF NOT EXISTS cms_assets (
  id TEXT PRIMARY KEY NOT NULL,
  object_key TEXT UNIQUE NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK(bytes > 0),
  sha256 TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('reserved','ready','failed')),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cms_public_assets (
  doc_id TEXT NOT NULL REFERENCES cms_documents(id),
  asset_id TEXT NOT NULL REFERENCES cms_assets(id),
  PRIMARY KEY(doc_id,asset_id)
);
CREATE INDEX IF NOT EXISTS cms_public_asset_idx ON cms_public_assets(asset_id);
CREATE TABLE IF NOT EXISTS cms_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  document_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cms_settings (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  writes_paused INTEGER NOT NULL DEFAULT 1 CHECK(writes_paused IN (0,1)),
  migration_verified INTEGER NOT NULL DEFAULT 0 CHECK(migration_verified IN (0,1))
);
INSERT OR IGNORE INTO cms_settings(singleton) VALUES(1);
