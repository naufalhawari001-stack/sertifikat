-- Bounded minute-slot aggregates: never store raw visitor IDs, timestamps per visitor,
-- or request metadata. Existing daily analytics and CMS documents are unchanged.
CREATE TABLE IF NOT EXISTS cms_analytics_live (
 slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 29),
 bucket INTEGER NOT NULL CHECK(bucket BETWEEN 0 AND 1023),
 minute INTEGER NOT NULL CHECK(minute>=0),
 rank INTEGER NOT NULL CHECK(rank BETWEEN 1 AND 247),
 PRIMARY KEY(slot,bucket)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS cms_analytics_live_minute ON cms_analytics_live(minute);
CREATE TABLE IF NOT EXISTS cms_analytics_live_budget (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 day TEXT NOT NULL,
 events INTEGER NOT NULL CHECK(events BETWEEN 0 AND 4000)
);
