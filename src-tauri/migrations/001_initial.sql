-- EdgePet 資料庫初始化 Migration v1

-- 使用者日誌
CREATE TABLE IF NOT EXISTS journals (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL UNIQUE,
  content    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- AI 對話紀錄
CREATE TABLE IF NOT EXISTS chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  role       TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 心跳執行紀錄（每日去重）
CREATE TABLE IF NOT EXISTS heartbeat_logs (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  date   TEXT NOT NULL,
  result TEXT,
  ran_at TEXT NOT NULL
);

-- 寵物資料（單筆，id=1）
CREATE TABLE IF NOT EXISTS pet (
  id                INTEGER PRIMARY KEY DEFAULT 1,
  name              TEXT    NOT NULL DEFAULT '小龍',
  species           TEXT    NOT NULL DEFAULT '龍',
  rarity            INTEGER NOT NULL DEFAULT 0,
  level             INTEGER NOT NULL DEFAULT 1,
  humor             INTEGER NOT NULL DEFAULT 10 CHECK(humor        BETWEEN 0 AND 100),
  creativity        INTEGER NOT NULL DEFAULT 10 CHECK(creativity   BETWEEN 0 AND 100),
  precision         INTEGER NOT NULL DEFAULT 10 CHECK(precision    BETWEEN 0 AND 100),
  insight           INTEGER NOT NULL DEFAULT 10 CHECK(insight      BETWEEN 0 AND 100),
  patience          INTEGER NOT NULL DEFAULT 10 CHECK(patience     BETWEEN 0 AND 100),
  evo_progress      INTEGER NOT NULL DEFAULT 0,
  chat_count        INTEGER NOT NULL DEFAULT 0,
  journal_days      INTEGER NOT NULL DEFAULT 0,
  last_journal_date TEXT,
  created_at        TEXT    NOT NULL
);

-- 設定（key-value）
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
)
