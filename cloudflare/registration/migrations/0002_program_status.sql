-- Additive migration: inherit the current master pause when introducing per-program
-- settings, and never overwrite an existing operator decision on a repeated run.
CREATE TABLE IF NOT EXISTS registration_program_status (
  program TEXT PRIMARY KEY,
  paused INTEGER NOT NULL DEFAULT 1 CHECK(paused IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO registration_program_status(program,paused,updated_at,updated_by)
SELECT 'Ahli K3 Umum', manual_pause, 0, '' FROM registration_guard WHERE singleton=1
UNION ALL SELECT 'Petugas P3K', manual_pause, 0, '' FROM registration_guard WHERE singleton=1
UNION ALL SELECT 'Pengawas Operasional Pertama (POP)', manual_pause, 0, '' FROM registration_guard WHERE singleton=1
UNION ALL SELECT 'Pengawas Operasional Madya (POM)', manual_pause, 0, '' FROM registration_guard WHERE singleton=1
UNION ALL SELECT 'Pengawas Operasional Utama (POU)', manual_pause, 0, '' FROM registration_guard WHERE singleton=1;
