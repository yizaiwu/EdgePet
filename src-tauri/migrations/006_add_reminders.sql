CREATE TABLE IF NOT EXISTS reminders (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  remind_at        TEXT    NOT NULL,
  repeat_type      TEXT    NOT NULL DEFAULT 'none',
  action_type      TEXT    NOT NULL DEFAULT 'none',
  is_active        INTEGER NOT NULL DEFAULT 1,
  snoozed_until    TEXT,
  last_reminded_at TEXT,
  created_at       TEXT    NOT NULL
)
