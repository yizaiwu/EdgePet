CREATE TABLE IF NOT EXISTS todos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT    NOT NULL,
  is_done     INTEGER NOT NULL DEFAULT 0,
  priority    TEXT    NOT NULL DEFAULT 'normal',
  done_at     TEXT,
  created_at  TEXT    NOT NULL
);

ALTER TABLE pet ADD COLUMN last_todo_date TEXT