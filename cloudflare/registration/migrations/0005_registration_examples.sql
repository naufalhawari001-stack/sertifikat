-- Illustrations for public registration guidance, never participant documents.
-- Bytes live in the existing CMS media bucket under a dedicated prefix.
CREATE TABLE IF NOT EXISTS registration_example_media (
 ref TEXT PRIMARY KEY,
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 16 AND 1048576),
 state TEXT NOT NULL CHECK(state IN ('reserved','ready')),
 created_at INTEGER NOT NULL,
 created_by TEXT NOT NULL,
 day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS registration_example_day ON registration_example_media(day);
