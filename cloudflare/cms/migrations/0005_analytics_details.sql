-- Additive, idempotent: never rewrite historical pageviews or CMS content.
CREATE TABLE IF NOT EXISTS cms_analytics_dimensions (
 day TEXT NOT NULL, dimension TEXT NOT NULL CHECK(dimension IN ('page','source','country','region','device')),
 value TEXT NOT NULL CHECK(length(value) BETWEEN 1 AND 200),
 views INTEGER NOT NULL CHECK(views BETWEEN 1 AND 5000),
 identified INTEGER NOT NULL DEFAULT 0 CHECK(identified BETWEEN 0 AND views),
 PRIMARY KEY(day,dimension,value)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS cms_analytics_unique (
 day TEXT NOT NULL, bucket INTEGER NOT NULL CHECK(bucket BETWEEN 0 AND 1023),
 rank INTEGER NOT NULL CHECK(rank BETWEEN 1 AND 247),
 PRIMARY KEY(day,bucket)
) WITHOUT ROWID;
