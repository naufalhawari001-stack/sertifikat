-- No backfill: notify only registrations completed after this migration.
-- The trigger runs in the same transaction as successful submission.
CREATE TABLE IF NOT EXISTS registration_notifications (
  registration_id TEXT PRIMARY KEY REFERENCES registrations(id),
  created_at INTEGER NOT NULL,
  admin_state TEXT NOT NULL DEFAULT 'pending' CHECK(admin_state IN ('pending','sending','sent','failed')),
  admin_attempts INTEGER NOT NULL DEFAULT 0,
  admin_next_at INTEGER NOT NULL DEFAULT 0,
  admin_claim_at INTEGER NOT NULL DEFAULT 0,
  admin_sent_at INTEGER,
  admin_message_id TEXT,
  participant_state TEXT NOT NULL DEFAULT 'pending' CHECK(participant_state IN ('pending','sending','sent','failed')),
  participant_attempts INTEGER NOT NULL DEFAULT 0,
  participant_next_at INTEGER NOT NULL DEFAULT 0,
  participant_claim_at INTEGER NOT NULL DEFAULT 0,
  participant_sent_at INTEGER,
  participant_message_id TEXT
);
CREATE INDEX IF NOT EXISTS registration_notifications_admin ON registration_notifications(admin_state,admin_next_at);
CREATE INDEX IF NOT EXISTS registration_notifications_participant ON registration_notifications(participant_state,participant_next_at);
CREATE TRIGGER IF NOT EXISTS registration_notify_submitted
AFTER UPDATE OF status ON registrations
WHEN OLD.status='uploading' AND NEW.status='submitted'
BEGIN
  INSERT OR IGNORE INTO registration_notifications(registration_id,created_at)
  VALUES(NEW.id,COALESCE(NEW.submitted_at,NEW.created_at));
END;
