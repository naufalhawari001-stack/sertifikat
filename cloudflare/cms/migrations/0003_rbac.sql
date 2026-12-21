-- Additive migration: never alters existing content, registrations or audit rows.
CREATE TABLE IF NOT EXISTS cms_users (
 email TEXT PRIMARY KEY COLLATE NOCASE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 role TEXT NOT NULL CHECK(role IN ('super_admin','administrator','editor','author')),
 status TEXT NOT NULL CHECK(status IN ('active','disabled','deleted')),
 protected INTEGER NOT NULL DEFAULT 0 CHECK(protected IN (0,1)),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 last_login INTEGER,
 session_after INTEGER NOT NULL DEFAULT 0,
 CHECK(protected=0 OR (role='super_admin' AND status='active'))
);
CREATE TRIGGER IF NOT EXISTS cms_protect_owner_update BEFORE UPDATE ON cms_users
 WHEN OLD.protected=1 AND (NEW.email<>OLD.email OR NEW.role<>'super_admin' OR NEW.status<>'active' OR NEW.protected<>1)
 BEGIN SELECT RAISE(ABORT,'protected administrator'); END;
CREATE TRIGGER IF NOT EXISTS cms_protect_owner_delete BEFORE DELETE ON cms_users
 WHEN OLD.protected=1 BEGIN SELECT RAISE(ABORT,'protected administrator'); END;
CREATE TABLE IF NOT EXISTS cms_role_permissions (
 role TEXT NOT NULL CHECK(role IN ('administrator','editor','author')),
 permission TEXT NOT NULL,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 PRIMARY KEY(role,permission)
);
CREATE TABLE IF NOT EXISTS cms_content_owners (
 item_key TEXT PRIMARY KEY REFERENCES cms_builder_items(key),
 owner_email TEXT NOT NULL REFERENCES cms_users(email)
);
-- Establish ownership at creation, never from an editor-supplied user field.
CREATE TRIGGER IF NOT EXISTS cms_article_owner AFTER INSERT ON cms_audit
 WHEN NEW.action IN ('article-save','article-publish') AND EXISTS(SELECT 1 FROM cms_users WHERE email=NEW.actor)
 BEGIN INSERT OR IGNORE INTO cms_content_owners(item_key,owner_email)
 SELECT key,NEW.actor FROM cms_builder_items WHERE key=NEW.document_id AND revision=1; END;
CREATE INDEX IF NOT EXISTS cms_audit_recent ON cms_audit(created_at DESC,id DESC);
