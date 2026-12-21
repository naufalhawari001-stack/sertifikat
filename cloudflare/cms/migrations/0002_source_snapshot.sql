CREATE TABLE IF NOT EXISTS cms_source_snapshot (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  digest TEXT NOT NULL,
  document_count INTEGER NOT NULL,
  asset_count INTEGER NOT NULL,
  asset_bytes INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('copying','verified')),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cms_source_records (
  source_id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  raw_json TEXT NOT NULL CHECK(json_valid(raw_json)),
  sha256 TEXT NOT NULL
);
