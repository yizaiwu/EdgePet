# EdgePet 專案指南

EdgePet 是 Windows 桌面寵物應用程式：使用者透過寫日誌、與 AI 對話讓寵物慢慢升級進化。
詳細規格見 [EdgePet_開發規格.txt](../EdgePet_開發規格.txt)，開發計劃見 [plan.md](../plan.md)。

---

## 技術棧

| 層次 | 技術 |
|------|------|
| Framework | Tauri v2（Edge WebView2，Windows 原生） |
| Frontend | React 19 + TypeScript 5 + TailwindCSS v4 |
| Data Storage | SQLite（`sqlx::SqlitePool` 手動管理，`tauri-plugin-sql` 保留供前端彈性使用） |
| Local AI | Transformers.js + ONNX Runtime（CPU 模式，Web Worker）+ 模型：`onnx-community/Qwen3-0.6B-ONNX`（首次啟動需網路下載，快取後完全離線） |
| Remote AI | `@ai-sdk/openai`（OpenAI-compatible，讀取 SQLite `settings` 表） |
| AI 介面 | Vercel AI SDK `streamText`（**僅遠端模式**）；本地 ONNX 模式按 Worker callback 逐 token 回傳；兩者共用 `sendChat(message, history, pet, onChunk, onDone, onStatus?)` 函式簽名，不經 Tauri event bus |
| Markdown 編輯器 | `@uiw/react-md-editor`（WYSIWYG 所見即所得，CSP 需 `unsafe-eval`） |
| Build | Vite v6 + Tauri |
| 發布 | Windows 免安裝可攜版（`pnpm tauri build`） |

---

## 架構概覽

```
src/
├── components/
│   ├── EggScreen/        # 首次孵蛋全屏（idle → cracking → revealed）
│   ├── TabBar/           # 頂部主 Tab bar（journal/tasks/reminder/crm）
│   ├── JournalList/      # 左欄：[日誌][筆記] Sub-Tab + 日期列表
│   ├── JournalEditor/    # 中欄：Markdown 日誌編輯器（[[autocomplete]] + BacklinksPanel）
│   ├── NotesList/        # 左欄：筆記卡片列表（Sub-Tab 筆記模式）
│   ├── NoteEditor/       # 中欄：筆記編輯器（title input + MDEditor + [[autocomplete]]）
│   ├── BacklinksPanel/   # 反向連結面板（折疊式，日誌/筆記共用）
│   ├── TasksView/        # Tasks Tab：全幅 Todo 列表
│   ├── ScheduleView/     # 提醒 Tab（顯示「🔔 提醒」）：提醒管理（提醒清單 ｜ 新增表單）；C1 改版取代舊 Cron 排程 UI
│   ├── ReminderPopupWindow/ # Tauri 原生子視窗提醒彈窗（?popup=1 路由；dismiss/snooze 按鈕）
│   ├── CrmView/          # CRM Tab：三欄（聯絡人清單 ｜ 聯絡人詳情 ｜ 互動記錄）（待實作）
│   ├── PetPanel/         # 右上：寵物狀態卡（屬性條、進化進度、⚙ 設定）
│   │   └── SettingsModal.tsx  # AI 設定、主題、筆記資料夾
│   └── ChatWindow/       # 右下：AI 串流聊天視窗
│       ├── parseWidgets.ts    # parseMessage() → Segment[]（text | widget | widget-error）；tryRescueWidget() 處理截斷/未閉合圍欄
│       └── WidgetRenderer.tsx # sandbox iframe widget 渲染（no-CDN，純 SVG）；fixWidgetCode() 自動修正 AI 輸出的常見錯誤
├── hooks/
│   ├── usePet.ts         # pet state + listen('pet:updated')
│   ├── useJournal.ts     # journal list, debounce save, keyword bonus
│   ├── useChat.ts        # chat history, streaming, chat_count+evo sync
│   ├── useTodos.ts       # todo CRUD
│   ├── useNotes.ts       # notes CRUD + selectedNote
│   ├── useCronRunner.ts  # @deprecated（C1 後停用）：舊 Cron 自動執行，保留不刪
│   └── useReminderRunner.ts # 30s 輪詢 check_due_reminders；到期→ new WebviewWindow 開提醒子視窗
├── lib/
│   ├── db.ts             # 所有 SQLite invoke 封裝（唯一前端 DB 入口）
│   ├── ai.ts             # sendChat 雙模式入口
│   ├── evolution.ts      # calcEvoProgress, nextRarityLabel, EVO_THRESHOLDS
│   ├── backlinks.ts      # parseLinks([[...]]), parseTags(#tag)
│   └── types.ts          # 所有共用型別
├── workers/
│   └── ai.worker.ts      # Transformers.js TextStreamer Web Worker
└── App.tsx               # 主佈局：flex-col（TabBar 頂部 + 主內容區）

src-tauri/
├── src/
│   ├── lib.rs            # Tauri 主進程，初始化 DB pool，執行 migrations 001～006；建立 data/{journals,crm,notes}/ 目錄
│   ├── commands/
│   │   ├── pet.rs        # get_pet, update_pet, hatch_pet
│   │   ├── journal.rs    # get_journals, get_journal, save_journal（含 [[]] 解析 + .md 備份）, delete_journal
│   │   ├── chat.rs       # get_chat_messages, add_chat_message, clear_chat_messages
│   │   ├── settings.rs   # get_setting, set_setting
│   │   ├── heartbeat.rs  # run_heartbeat（每日去重，5 屬性 +1）
│   │   ├── evolution.rs  # check_evolution（驗證門檻，進化，重算 evo_progress）
│   │   ├── todos.rs      # get_todos, create_todo, toggle_todo, update_todo, delete_todo
│   │   ├── cron.rs       # get/create/toggle/delete_cron_task, get_task_logs, run_cron_task（保留，舊資料相容）
│   │   ├── reminders.rs  # get/create/delete_reminder, check_due_reminders, dismiss_reminder, snooze_reminder
│   │   ├── notes.rs      # get_notes, get_note, create_note, save_note, delete_note, get_backlinks, set_notes_folder
│   │   └── crm.rs        # get/create/update/delete_contact, get/create/delete_interaction（含 .md 備份）
│   └── mod.rs
├── migrations/
│   ├── 001_initial.sql          # journals, chat_messages, heartbeat_logs, pet, settings
│   ├── 002_add_todos.sql        # todos + ALTER TABLE pet ADD COLUMN last_todo_date
│   ├── 003_add_cron_tasks.sql   # cron_tasks, task_logs
│   ├── 004_add_notes.sql        # notes, note_links + ALTER TABLE pet ADD COLUMN last_note_date
│   ├── 005_add_crm.sql          # contacts, interactions + ALTER TABLE pet ADD COLUMN last_crm_date
│   └── 006_add_reminders.sql    # reminders（標題、下次觸發時間、repeat_type、action_type、is_active、snoozed_until）
└── tauri.conf.json
```

**主佈局（App.tsx）**：
- 最外層：`flex-col h-screen`（頂部 TabBar，下方 flex-1 主內容區）
- 主內容依頂部 Tab 切換左+中欄；右欄（PetPanel + ChatWindow）永遠可見
- `journal` tab 進一步有 `[日誌][筆記]` Sub-Tab：
  - 日誌模式：JournalList（日期清單）+ JournalEditor
  - 筆記模式：JournalList（Sub-Tab 僅顯示切換欄）+ NotesList + NoteEditor

---

## SQLite Schema

```sql
-- 核心：使用者日誌
CREATE TABLE journals (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL UNIQUE,   -- YYYY-MM-DD
  content    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- AI 對話紀錄
CREATE TABLE chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  role       TEXT NOT NULL,          -- 'user' | 'assistant'
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 心跳執行紀錄（每日去重）
CREATE TABLE heartbeat_logs (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  date   TEXT NOT NULL,
  result TEXT,
  ran_at TEXT NOT NULL
);

-- 寵物資料（單筆，id=1）
CREATE TABLE pet (
  id                INTEGER PRIMARY KEY DEFAULT 1,
  name              TEXT    NOT NULL DEFAULT '小龍',
  species           TEXT    NOT NULL DEFAULT '龍',
  rarity            INTEGER NOT NULL DEFAULT 0,   -- 0普通 1非凡 2稀有 3史詩 4傳說
  level             INTEGER NOT NULL DEFAULT 1,
  humor             INTEGER NOT NULL DEFAULT 10  CHECK(humor        BETWEEN 0 AND 100),
  creativity        INTEGER NOT NULL DEFAULT 10  CHECK(creativity   BETWEEN 0 AND 100),
  precision         INTEGER NOT NULL DEFAULT 10  CHECK(precision    BETWEEN 0 AND 100),
  insight           INTEGER NOT NULL DEFAULT 10  CHECK(insight      BETWEEN 0 AND 100),
  patience          INTEGER NOT NULL DEFAULT 10  CHECK(patience     BETWEEN 0 AND 100),
  evo_progress      INTEGER NOT NULL DEFAULT 0,
  chat_count        INTEGER NOT NULL DEFAULT 0,
  journal_days      INTEGER NOT NULL DEFAULT 0,
  last_journal_date TEXT,
  last_todo_date    TEXT,   -- 002_add_todos.sql 加入
  last_note_date    TEXT,   -- 004_add_notes.sql 加入
  last_crm_date     TEXT,   -- 005_add_crm.sql 加入
  created_at        TEXT    NOT NULL
);

-- settings kv store
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- todos（002_add_todos.sql）
CREATE TABLE todos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT    NOT NULL,
  priority   TEXT    NOT NULL DEFAULT 'normal',  -- 'high' | 'normal'
  is_done    INTEGER NOT NULL DEFAULT 0,
  done_at    TEXT,
  created_at TEXT    NOT NULL
);

-- Cron 排程（003_add_cron_tasks.sql）
CREATE TABLE cron_tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  cron_expr   TEXT    NOT NULL,
  action_type TEXT    NOT NULL DEFAULT 'heartbeat',
  is_enabled  INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  created_at  TEXT    NOT NULL
);
CREATE TABLE task_logs (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  status  TEXT    NOT NULL,  -- 'success' | 'error'
  result  TEXT,
  ran_at  TEXT    NOT NULL
);

-- 筆記（004_add_notes.sql）
CREATE TABLE notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL UNIQUE,
  content    TEXT NOT NULL DEFAULT '',
  tags       TEXT NOT NULL DEFAULT '[]',  -- JSON array
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE note_links (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL,    -- 'note' | 'journal'
  source_id   INTEGER NOT NULL,
  target_type TEXT NOT NULL,    -- 'note' | 'journal'
  target_id   INTEGER NOT NULL,
  target_ref  TEXT NOT NULL,    -- 原始 [[引用文字]]
  UNIQUE(source_type, source_id, target_type, target_id)
);

-- 提醒（006_add_reminders.sql）
CREATE TABLE reminders (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  remind_at        TEXT    NOT NULL,  -- ISO YYYY-MM-DDTHH:MM，下次觸發時間
  repeat_type      TEXT    NOT NULL DEFAULT 'none',  -- none|daily|weekly|monthly
  action_type      TEXT    NOT NULL DEFAULT 'none',  -- none|heartbeat（關閉彈窗時觸發屬性 +1）
  is_active        INTEGER NOT NULL DEFAULT 1,
  snoozed_until    TEXT,              -- 貪睡到指定時間（ISO），NULL = 未貪睡
  last_reminded_at TEXT,
  created_at       TEXT    NOT NULL
);

-- CRM（005_add_crm.sql）
CREATE TABLE contacts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  company    TEXT NOT NULL DEFAULT '',
  role       TEXT NOT NULL DEFAULT '',
  email      TEXT NOT NULL DEFAULT '',
  phone      TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE interactions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id     INTEGER NOT NULL REFERENCES contacts(id),
  type           TEXT NOT NULL DEFAULT 'note',  -- 'note' | 'call' | 'meeting' | 'email'
  summary        TEXT NOT NULL DEFAULT '',
  happened_at    TEXT NOT NULL,
  follow_up_date TEXT,   -- 非空 → 自動建立 todo「跟進：{contact.name}」
  created_at     TEXT NOT NULL
);
-- ALTER TABLE pet ADD COLUMN last_crm_date TEXT  ← 005_add_crm.sql 加入
```

---

## 核心慣例

### Tauri 通訊
- 前端透過 `@tauri-apps/api/core` 的 `invoke()` 呼叫 Rust commands
- **Command 命名規範**：一律用 `snake_case`；所有命令見 `src-tauri/src/commands/` 各檔案
- DB 操作統一走 `src/lib/db.ts` 封裝，**禁止在元件中直接 `invoke` SQL**
- **Rust 修改 pet 狀態後必須 `app_handle.emit("pet:updated", ())`**；前端 `PetPanel` 以 `listen("pet:updated", () => refetchPet())` 訂閱
- **AI 串流**：不經 Tauri event bus（Tauri v2 前端 `emit` 不能被前端 `listen` 收到）

### DB Pool 架構
- `src-tauri/src/lib.rs` 以 `sqlx::SqlitePool` 手動初始化，管理 `AppDb` state
- Migrations 以 `include_str!` 載入後 `split(';')` 逐句執行；001 用 `expect` 強制成功；002～005 用 `let _ = ...` 忽略錯誤（允許 `ALTER TABLE ADD COLUMN` 重複執行）
- `tauri-plugin-sql` 保留在 Cargo.toml，供前端有需要時使用，但主要 DB 操作走 Rust commands

### 本地 AI / 外部 AI（雙模式）
- `src/lib/ai.ts` 是唯一 AI 入口：
  - **本地 ONNX**：`src/workers/ai.worker.ts`（`TextStreamer` + `postMessage` callback，`<think>...</think>` 過濾）
  - **遠端 OpenAI-compatible**：`@ai-sdk/openai` + `streamText`，設定讀自 SQLite `settings`
- `remote_api_key` 只在前端 `ai.ts` 讀取設定後直接傳給 HTTP 請求，絕不寫入 log

### 筆記與雙向連結
- `save_note` / `save_journal` 儲存後自動解析 `[[...]]`，差異更新 `note_links`（先刪再插）
- `[[` 觸發 autocomplete overlay，列出所有 `notes.title` + `journals.date`
- 反向連結由 `get_backlinks(target_type, target_id)` 查詢，`BacklinksPanel` 元件渲染
- **Markdown 備份**（三種資料皆有，IO 錯誤一律 `let _ =` 忽略，不阻斷主流程）：
  - 筆記：`save_note`/`delete_note` 同步至 `settings.notes_folder`（預設 `data/notes/`），檔名 `{sanitized_title}_{id}.md`（空格及特殊字元替換為 `-`）
  - 日誌：`save_journal`/`delete_journal` 同步至 `data/journals/{date}.md`（格式：`# YYYY-MM-DD\n\n{content}`）
  - CRM：`create/update_contact`、`create/delete_interaction` 後重寫 `data/crm/{sanitized_name}_{id}.md`（含聯絡人基本資料 + 互動記錄時間線）；`delete_contact` 後刪除對應 .md
- `title UNIQUE` 衝突：`create_note`/`save_note` 回傳 `Err("標題已存在")`；前端在 NotesList 新增時即時比對禁用確認按鈕

### 聊天視窗生成式 UI / Widget
- AI 可在聊天訊息中嵌入互動 SVG 圖表，觸發格式為特殊 Markdown 圍欄：
  ````
  ```show-widget
  {"title":"pet_stats","widget_code":"<svg>...</svg>"}
  ```
  ````
- **`parseWidgets.ts`** 的 `parseMessage(content): Segment[]` 解析上述圍欄，回傳 `{type:'text', text}` 或 `{type:'widget', title, code}` 分段
- **`WidgetRenderer.tsx`** 用 `<iframe sandbox="allow-scripts" srcdoc={...} />` 渲染：
  - srcdoc meta CSP：`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'`（完全封鎖外部網路）
  - `sandbox="allow-scripts"` 不含 `allow-same-origin`（widget JS 無法呼叫 Tauri invoke）
  - ResizeObserver + `postMessage` 回報高度，iframe 動態撐高（max-h-80 = 320px）
  - 用 `widgetCode` 前 200 字為 key 快取高度，防串流切換跳動
- **widget 內容限制：純 SVG + 內聯 CSS/JS，禁止引用任何外部 CDN**
- **僅遠端模式**的 `buildSystemPrompt()` 末尾追加 widget 格式說明；本地 ONNX 模式不注入（0.6B 模型無法可靠遵從複雜格式）
- 串流未完成時（圍欄開啟但未閉合）顯示 `animate-pulse` shimmer 骨架；閉合後才 parse JSON 渲染

### 寵物成長觸發點
- **日誌儲存（debounce 1 秒）**：`last_journal_date ≠ today` → `journal_days +1`；同時執行關鍵詞比對，命中屬性 +1（每屬性每天上限 +3）。日期用 `new Date().toLocaleDateString('sv')`。
- **AI 對話**：每次 AI 回覆後 `chat_count +1`、重算 `evo_progress`、`emit("pet:updated")`。
- **Todo 完成**（0→1）：`last_todo_date ≠ today` → `patience +1`（Rust `toggle_todo`）；反向操作（1→0）不扣分。
- **筆記儲存**：`last_note_date ≠ today` → `insight +1`（Rust `create_note` / `save_note`）；每日首次計分。
- **heartbeat**：`run_heartbeat` 每日去重，5 項屬性各 +1；**C1 改版後**由 `action_type='heartbeat'` 的提醒彈窗「關閉」動作觸發（`dismiss_reminder` 內呼叫）；使用者建立每日重複提醒並在彈窗中點「關閉」即可計分。
- **CRM 互動記錄**：`create_interaction` 後，`last_crm_date ≠ today` → `creativity +1`；`follow_up_date` 非空 → 自動 `INSERT INTO todos`（標題「跟進：{name}」）。
- 進化條件需同時滿足日誌天數與對話次數（見 `src/lib/evolution.ts`）。

### 進化稀有度

**稀有度顯示**：★普通 / ★★非凡 / ★★★稀有 / ★★★★史詩 / ★★★★★傳說

| 階段 | 所需累計日誌天數 | 所需累計對話次數 |
|------|----------------|----------------|
| 普通 → 非凡 | 7 | 20 |
| 非凡 → 稀有 | 20 | 60 |
| 稀有 → 史詩 | 45 | 120 |
| 史詩 → 傳說 | 90 | 200 |

> `journal_days`、`chat_count` 進化後**不重置**，表格為累計總值。

### 首次孵蛋體驗
- 首次開啟顯示全屏蛋畫面（`EggScreen`）→ 點擊孵化 → 時間戳 hash 決定物種（12 種）與稀有度（普通 60% / 非凡 25% / 稀有 10% / 史詩 4% / 傳說 1%）→ 300ms 淡入切換主佈局

---

## 建置與執行

```bash
# 安裝依賴
pnpm install

# 開發模式（Tauri + Vite hot reload）
pnpm tauri dev

# 生產建置（Windows portable）
pnpm tauri build
```

> **注意**：需預先安裝 [Rust toolchain](https://rustup.rs/) 與 [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)。

---

## 開發進度

> **慣例**：每完成一個步驟，立即執行 `git add -A && git commit -m "步驟N: <描述>"` 儲存進度。

| 步驟 | 狀態 | Commit | 內容 |
|------|------|--------|------|
| 1 | ✅ | — | 需求確認 & 計劃 |
| 2 | ✅ | `5214378` | Tauri + React + TS + Tailwind + SQLite 骨架 |
| 3 | ✅ | `1263fae` | SQLite migrations + Rust commands + db.ts |
| 4 | ✅ | `eddd4b2` | 三欄佈局 + Markdown + debounce + keyword bonus |
| 5 | ✅ | `390c887` | PetPanel + SettingsModal |
| 6 | ✅ | `c12c148` | ChatWindow + Web Worker AI + 雙模式 ai.ts |
| 7 | ✅ | `101b0a2` | EggScreen 孵蛋首次體驗 |
| 8+9 | ✅ | `406d17e` | Heartbeat + check_evolution Rust commands |
| 10 | ✅ | `9f660e7` | Todo Tasks UI + 主 Tab bar 架構 |
| 11 | ✅ | `1be4f2f` | Cron 排程 UI（任務 CRUD + 手動執行 + 執行記錄） |
| 13 | ✅ | `c7001ad` | 筆記系統 + 雙向連結（NotesList/NoteEditor/BacklinksPanel） |
| A1+A2 | ✅ | `35ca229` | Tray Icon 系統匣 + Cron 自動排程執行（useCronRunner） |
| 12 | ✅ | `b88a90a` | CRM 系統（聯絡人 + 互動記錄 + follow_up Auto-todo） |
| fix | ✅ | `d5ea5f4` | 修復 Tray Icon 圖示（bundle.icon + default_window_icon） |
| fix | ✅ | `16540de` | 新增「選擇資料夾」對話框（tauri-plugin-dialog） |
| fix | ✅ | `ba0504b` | PetPanel 動態 emoji + cronTaskCount + ring-2 |
| fix | ✅ | `a23992d` | Worker 重載（reloadWorker）+ ONNX 下載進度顯示 |
| fix | ✅ | `09a08f9` | 修復 useCronRunner stale tasks + 更新 copilot-instructions.md |
| fix | ✅ | `885015a` | 日誌日期選擇器 + SettingsModal Worker 重置提示 + 文件修正 |
| fix | ✅ | `11c6db7` | docs: sendChat 簽名更新 + 補全 Invoke 表（含 CRM 命令） |
| fix | ✅ | `06f4fe6` | Pet struct 補齊 last_todo/note/crm_date，修復 sqlx panic |
| fix | ✅ | `966c346` | 可攜版路徑：SQLite + 筆記備份改存 exe 同層 `data/` 目錄 |
| fix | ✅ | — | 日誌 & CRM Markdown 備份至 `data/journals/` 和 `data/crm/` |
| B1 | ✅ | — | ChatWindow 生成式 UI（`show-widget` 圍欄 + sandbox iframe，無外部 CDN） |
| fix | ✅ | `c3009db` | Widget SVG CSS 類別選擇器 `.` 前綴修正 + postMessage ev.source 來源過濾 |
| fix | ✅ | `a680053` | WidgetRenderer `fixWidgetCode`：rx/ry CSS 屬性自動補 `px` |
| fix | ✅ | `ce87393` | Widget JSON 截斷救援（`tryRescueWidget`）+ `widget-error` Segment 型別 + AI prompt 800 字元限制 |
| fix | ✅ | `8e3705b` | SVG 截斷自動補閉合 `</svg>` 標籤 |
| fix | ✅ | `80d0576` | 未閉合 `show-widget` 圍欄救援（統一 `tryRescueWidget`，處理 token 耗盡導致缺少結尾 ` ``` `） |
| fix | ✅ | `b6d896b` | "Made with ❤️ by 乙仔" 字體樣式修正（`text-xs text-gray-700` → `text-sm text-gray-400`） |
| fix | ✅ | `5dbbc6c` | AI 靜默失敗修復：`useChat.send` 加 try/catch、空回應顯示提示訊息、`chat_count` 條件計分 |
| fix | ✅ | `2c3eef8` | SVG 自動注入 `viewBox` + 響應式縮放（`max-width: 100%; height: auto`），修復圖表部分顯示問題 |
| fix | ✅ | `2f5f020` | think 區塊摺疊顯示（`parseThinkContent`）+ 移除誤導性錯誤訊息 |
| fix | ✅ | `e3b483b` | 遠端 API 送出後無視覺回饋：`onStatus` 連線狀態 + 移除 streaming 指示器條件 |
| fix | ✅ | `6202516` | Widget 圖表不完整：`maxOutputTokens` 512→1536 + SVG 移除固定 width/height 屬性 |
| fix | ✅ | `02c71b2` | 新增 README.md + 修正 LICENSE（專案名稱、Threads domain、準據法） |
| C1 | 🔲 | — | 排程系統改版為提醒系統（Tauri 原生子視窗、snooze/dismiss、heartbeat 整合、重複類型） |

> 核心功能均已完成。C1 提醒系統為下一個主要開發目標（詳見 [plan.md - C1](../plan.md#c1排程系統改版為提醒管理系統)）。
