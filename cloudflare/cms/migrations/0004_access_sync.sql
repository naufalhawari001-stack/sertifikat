-- Non-destructive operational heartbeat. Contains no email addresses, tokens or content.
CREATE TABLE IF NOT EXISTS cms_access_sync_state (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 last_success INTEGER NOT NULL,
 active_users INTEGER NOT NULL CHECK(active_users BETWEEN 1 AND 44)
);
