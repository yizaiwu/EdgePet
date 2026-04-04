CREATE TABLE IF NOT EXISTS cron_tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  cron_expr   TEXT    NOT NULL,
  action_type TEXT    NOT NULL DEFAULT 'heartbeat',
  is_enabled  INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  created_at  TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS task_logs (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  status  TEXT    NOT NULL,
  result  TEXT,
  ran_at  TEXT    NOT NULL
)
