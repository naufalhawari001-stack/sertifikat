-- Additive: preserves submissions, program switches, and notification queues.
CREATE TABLE IF NOT EXISTS registration_content (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 draft_json TEXT, published_json TEXT,
 revision INTEGER NOT NULL DEFAULT 0,
 published_revision INTEGER NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL DEFAULT 0,
 updated_by TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO registration_content(singleton) VALUES(1);
CREATE TABLE IF NOT EXISTS registration_extra_values (
 registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
 field_id TEXT NOT NULL, label TEXT NOT NULL, value TEXT NOT NULL,
 PRIMARY KEY(registration_id,field_id)
);
