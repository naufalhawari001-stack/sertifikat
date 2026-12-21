PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  submitted_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('uploading','submitted','review','revision','verified','cleanup','failed')),
  scheme TEXT NOT NULL, program TEXT NOT NULL,
  nama TEXT NOT NULL, nik TEXT NOT NULL, tempat_lahir TEXT NOT NULL, tanggal_lahir TEXT NOT NULL,
  email TEXT NOT NULL, nomor_wa TEXT NOT NULL, jumlah_bawahan INTEGER NOT NULL,
  consent_at INTEGER NOT NULL,
  reserved_bytes INTEGER NOT NULL CHECK(reserved_bytes >= 0),
  reserved_objects INTEGER NOT NULL CHECK(reserved_objects >= 0)
);
CREATE INDEX IF NOT EXISTS reg_time ON registrations(created_at DESC);
CREATE INDEX IF NOT EXISTS reg_status ON registrations(status,created_at);
CREATE TABLE IF NOT EXISTS registration_files (
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, label TEXT NOT NULL, object_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL, bytes INTEGER NOT NULL CHECK(bytes>0),
  PRIMARY KEY(registration_id,kind)
);
CREATE TABLE IF NOT EXISTS registration_guard (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  manual_pause INTEGER NOT NULL DEFAULT 1 CHECK(manual_pause IN(0,1))
);
INSERT OR IGNORE INTO registration_guard(singleton,manual_pause) VALUES(1,1);
CREATE TABLE IF NOT EXISTS registration_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id TEXT, actor TEXT NOT NULL, action TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reg_audit_time ON registration_audit(created_at);
