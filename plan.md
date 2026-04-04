# EdgePet 開發計劃

## 專案概述

EdgePet 是一個 Windows 桌面寵物應用程式，靈感來自 CodePilot 的寵物助理系統。
使用者透過日常使用（日誌、任務、AI 對話）讓寵物慢慢升級進化。

---

## 技術棧

| 層次 | 技術 |
|------|------|
| Framework | Tauri（Edge WebView2，Windows 原生） |
| Frontend | React + TypeScript + TailwindCSS |
| Data Storage | SQLite（tauri-plugin-sql） |
| Scheduling | Rust `tokio::time` + [`cron`](https://crates.io/crates/cron) crate（`src-tauri` 自實作排程，無第三方 Tauri 插件） |
| Local AI | Transformers.js（ONNX Runtime，CPU 模式）+ 模型：`onnx-community/Qwen3-0.6B-ONNX`（首次啟動需網路下載 ~600 MB，快取後完全離線） |
| Remote AI | `@ai-sdk/openai`（OpenAI-compatible，讀取 SQLite `settings` 表設定） |
| AI 介面 | Vercel AI SDK `streamText`（**僅遠端模式**）；本地 ONNX 模式按 Worker callback 逐 token 回傳；兩者共用 `sendChat(message, history, pet, onChunk, onDone, onStatus?)` 函式簽名，不經 Tauri event bus |
| Markdown 編輯器 | `@uiw/react-md-editor`（WYSIWYG 所見即所得） |
| 視窗管理 | Tauri Tray API（最小化到系統匣） |
| 檔案讀寫 | Rust `std::fs`（.md 備份輸出，`notes.rs` 直接呼叫，無需額外 plugin） |
| 對話框 | `tauri-plugin-dialog`（系統資料夾選擇器） |
| Build | Vite + Tauri |
| 發布 | Windows 免安裝可攜版（`.exe` 單一資料夾，手動 zip `target/release/` + `data/`） |

---

## UI 設計（設計稿 1）

### 視窗規格
- 預設尺寸：**1200 × 750 px**，可拖拉調整（`tauri.conf.json`: `width: 1200, height: 750, resizable: true`）
- Tray 圖示左鍵點擊：還原視窗並置前；關閉按鈕：最小化到系統匣（不結束程式）

### 寵物面板（側邊欄 / 浮動視窗）
- 寵物卡片：名稱、稀有度標籤（★普通）、物種（龍）、設定齒輪
- 屬性條（5 項）：幽默 / 創意 / 精確 / 洞察 / 耐心，帶數值
- 狀態指示：♡ 心跳、記憶 N、定時任務 N
- 進化進度條：顯示「下一級：稀有」
- 底部按鈕：「檢查進化」

### 日誌主畫面（三欄式）

```
┌──────────┬─────────────────────┬──────────────────────┐
│  日期列表  │    Markdown 日誌     │  右上：寵物狀態卡片    │
│          │                     │  右下：AI 聊天視窗     │
│ 2026-04-02│  # 今日筆記          │ ┌──────────────────┐ │
│ 2026-04-01│  ...                │ │ 🐉 等級3 ★★普通   │ │
│ 2026-03-31│                     │ │ 幽默 ████ 72     │ │
│  ...      │  （即時 Markdown     │ └──────────────────┘ │
│           │   渲染 + 編輯）      │ ┌──────────────────┐ │
│           │                     │ │  AI 聊天訊息...   │ │
│           │                     │ │  [輸入框] [送出]  │ │
└──────────┴─────────────────────┴──────────────────────┘
```

- 左欄：日期列表，依 `date` **遞減排序**（最新日期在最上方），點選切換日誌；頂部有「**+ 新增**」按鈕，點擊後彈出日期選擇器（預設今日），確認後於 `journals` 建立新筆記並自動跳到該日誌；初始 content 為日期標題（如 `# 2026-04-03`）
- 中欄：Markdown 日誌編輯器（即時渲染，所見即所得）
- 右上：寵物狀態縮略卡（圖示、等級、屬性條）
- 右下：與寵物 AI 的聊天視窗（串流回應）

---

## SQLite Schema

### `journals`（核心：使用者日誌）

```sql
CREATE TABLE journals (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  date      TEXT NOT NULL UNIQUE,  -- YYYY-MM-DD
  content   TEXT NOT NULL DEFAULT '',  -- Markdown 原文
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### `chat_messages`（AI 對話紀錄）

```sql
CREATE TABLE chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  role       TEXT NOT NULL,  -- 'user' | 'assistant'
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

### `pet`（寵物資料，單筆）

```sql
CREATE TABLE pet (
  id        INTEGER PRIMARY KEY DEFAULT 1,
  name      TEXT    NOT NULL DEFAULT '小龍',  -- hatch_pet 依物種 hash 明確傳入；此 DEFAULT 僅為 SQL 語法需求，不代表固定為龍
  species   TEXT    NOT NULL DEFAULT '龍',     -- 同上，實際由 (timestamp/100)%12 決定
  rarity    INTEGER NOT NULL DEFAULT 0,  -- 0普通 1非凡 2稀有 3史詩 4傳說
  level     INTEGER NOT NULL DEFAULT 1,  -- 孵化後=1，每次進化成功+1，最高5
  humor     INTEGER NOT NULL DEFAULT 10 CHECK(humor      BETWEEN 0 AND 100),
  creativity INTEGER NOT NULL DEFAULT 10 CHECK(creativity BETWEEN 0 AND 100),
  precision INTEGER NOT NULL DEFAULT 10 CHECK(precision   BETWEEN 0 AND 100),
  insight   INTEGER NOT NULL DEFAULT 10 CHECK(insight     BETWEEN 0 AND 100),
  patience  INTEGER NOT NULL DEFAULT 10 CHECK(patience    BETWEEN 0 AND 100),
  evo_progress         INTEGER NOT NULL DEFAULT 0,
  chat_count           INTEGER NOT NULL DEFAULT 0,  -- 同時作為「記憶 N」UI 顯示值
  journal_days         INTEGER NOT NULL DEFAULT 0,
  last_journal_date    TEXT,               -- 最近一次計入 journal_days 的日期（NULL=從未），用於 debounce 去重
  -- last_todo_date TEXT  ← 由 002_add_todos.sql 以 ALTER TABLE ADD COLUMN 加入（步驟 10）
  -- last_note_date TEXT  ← 由 004_add_notes.sql 以 ALTER TABLE ADD COLUMN 加入（步驟 13）
  created_at           TEXT    NOT NULL
);
```

### `settings`（應用程式設定）

```sql
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 初始 seed
INSERT INTO settings (key, value) VALUES
  ('ai_mode',             'local'),
  ('remote_base_url',     ''),
  ('remote_api_key',      ''),
  ('remote_model',        'gpt-4o-mini'),
  ('model_path',          'onnx-community/Qwen3-0.6B-ONNX'),  -- Qwen3 純文字 Text Generation；non-thinking 控制見「AI 系統 Prompt 規格」
  ('chat_history_limit',  '20'),
  ('theme',               'dark'),
  ('system_prompt',       '');
-- ⚠️ notes_folder 由 004_add_notes.sql 的 INSERT 加入，此處不含該鍵，避免 PRIMARY KEY 衝突
```

### `heartbeat_logs`（心跳執行紀錄，用於每日去重）

```sql
CREATE TABLE heartbeat_logs (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  date   TEXT NOT NULL UNIQUE,  -- YYYY-MM-DD；UNIQUE 約束防止重複執行，搭配 INSERT OR IGNORE
  result TEXT,                  -- JSON 摘要：{humor:+1, creativity:+1, precision:+1, insight:+1, patience:+1}
  ran_at TEXT NOT NULL
);
```

### `notes`（使用者筆記，local-first Markdown）

```sql
CREATE TABLE notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL UNIQUE,
  content    TEXT NOT NULL DEFAULT '',   -- Markdown 原文
  tags       TEXT NOT NULL DEFAULT '[]', -- JSON array，如 ["article","todo"]
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

> `title UNIQUE` 衝突處理：`create_note` / `save_note` 在 title 衝突時回傳 `Err("標題已存在")`；前端應即時比對現有 `get_notes` 結果，衝突時禁用確認按鈕，避免 SQLite UNIQUE 例外直接透漏至 UI。

### `note_links`（雙向連結索引）

```sql
CREATE TABLE note_links (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL,    -- 'note' | 'journal'
  source_id   INTEGER NOT NULL,
  target_type TEXT NOT NULL,    -- 'note' | 'journal'
  target_id   INTEGER NOT NULL,
  target_ref  TEXT NOT NULL,    -- 原始 [[引用文字]]（如 [[深度工作]]）
  UNIQUE(source_type, source_id, target_type, target_id)
);
```

> `note_links` 由 `save_note` / `save_journal` 時自動重新解析內容中的 `[[...]]` 語法並更新，無需手動維護。

### `todos`（使用者待辦事項）

```sql
CREATE TABLE todos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT    NOT NULL,
  priority   TEXT    NOT NULL DEFAULT 'normal',  -- 'high' | 'normal' | 'low'
  is_done    INTEGER NOT NULL DEFAULT 0,          -- 0=未完成 1=已完成
  done_at    TEXT,                               -- 完成時間（NULL=未完成）
  created_at TEXT NOT NULL
);
```

---

## 核心系統設計

### 寵物系統

#### 首次啟動狀態機

```
App 啟動
  └─ 查詢 pet WHERE id = 1
        ├─ 不存在 → 顯示孵蛋畫面（蛋動畫）
        │            ↓ 使用者點擊「孵化」
        │            ↓ timestamp hash → 決定物種 + 稀有度
        │            ↓ INSERT INTO pet ... → 跳往主畫面
        └─ 存在   → 直接顯示主畫面（三欄式）
```

#### 物種清單（共 12 種）

| 物種     | 圖示 | 預設名 | 說明           |
|----------|------|--------|----------------|
| 龍       | 🐉   | 小龍   | 傳說生物，萬能 |
| 貓       | 🐱   | 小咪   | 獨立、高傲     |
| 鳥       | 🐦   | 小風   | 自由飛翔       |
| 狐       | 🦊   | 小狐   | 聰慧狡黠       |
| 兔       | 🐰   | 小兔   | 溫柔快速       |
| 龜       | 🐢   | 小龜   | 穩健長壽       |
| 狼       | 🐺   | 小狼   | 團隊領袖       |
| 虎       | 🐯   | 小虎   | 勇猛直率       |
| 熊       | 🐻   | 小熊   | 憨厚可靠       |
| 鳳凰     | 🦅   | 小鳳   | 涅槃重生       |
| 獨角獸   | 🦄   | 小麒   | 純粹神祕       |
| 幽靈     | 👻   | 小幽   | 神出鬼沒       |

> 寵物圖示使用 **emoji 文字**直接顯示（不需準備圖片素材），建議渲染尺寸 2–4rem。

物種由 `(timestamp / 100) % 12` 決定（0–11 對應上表）；稀有度由 `timestamp % 100` 決定：

| 數值範圍 | 稀有度 | 機率 |
|----------|--------|------|
| 0–59     | 普通   | 60%  |
| 60–84    | 非凡   | 25%  |
| 85–94    | 稀有   | 10%  |
| 95–98    | 史詩   | 4%   |
| 99       | 傳說   | 1%   |

**稀有度顯示格式**（PetPanel 卡片標籤）：

| rarity | 顯示 |
|--------|------|
| 0 | ★普通 |
| 1 | ★★非凡 |
| 2 | ★★★稀有 |
| 3 | ★★★★史詩 |
| 4 | ★★★★★傳說 |

#### 屬性（5 項）
- 幽默 / 創意 / 精確 / 洞察 / 耐心

#### 進化條件（同時滿足）與 evo_progress 公式

| 進化         | 所需日誌天數 | 所需對話次數 |
|--------------|------------|------------|
| 普通 → 非凡  | 7          | 20         |
| 非凡 → 稀有  | 20         | 60         |
| 稀有 → 史詩  | 45         | 120        |
| 史詩 → 傳說  | 90         | 200        |

> ⚠️ 表格數值為**累計總值**（`journal_days` / `chat_count` 進化後**不重置**）。進化後已累積的天數和對話次數直接對比下一階段所需累計值。

`level` 欄位：孵化後初始為 1，每次進化成功 +1（最高 5）。UI 顯示為「等級 N」。

`evo_progress`（0–100 整數）計算公式：

```
evo_progress = floor(
  min(journal_days / required_days,  1.0) * 50
+ min(chat_count   / required_chats, 1.0) * 50
)
```

`evo_progress` UI 顯示：百分比進度條（0–100%），旁邊顯示「**N / 100**」。達 100 時「檢查進化」按鈕高亮閃爍（`animate-pulse` + `ring-2`）。

例：普通階段（需 7 天 + 20 次），已寫 4 天、對話 10 次 → `(4/7)*50 + (10/20)*50 ≈ 28 + 25 = 53`

進化後示範：進化到非凡時已累計 7 天 + 20 次 → 非凡階段（需 20 天 + 60 次）起始進度即為 `(7/20)*50 + (20/60)*50 ≈ 34`。

### 日誌連動成長
- **`journal_days` 增加時機**：每次日誌 debounce 儲存時，若 `pet.last_journal_date ≠ today`，立即 `journal_days +1`、`last_journal_date = today`（不依賴 heartbeat cron）。
- **AI 對話**：每次 AI 回覆寫入 `chat_messages` 後，立即 `chat_count +1`、重新計算 `evo_progress` 存 DB、`emit("pet:updated", ())`。
- **日誌關鍵詞 → 屬性加成**：同次 debounce 儲存時，對日誌內容做關鍵詞比對，命中對應屬性 +1，當日同一屬性最多 +3（透過 `last_journal_date` 去重，同一天多次儲存不重複計分）。此加成與 heartbeat cron 完全無關。

#### 屬性關鍵詞對照表（每屬性每天上限 +3）

| 屬性                | 關鍵詞（任意包含即計分）                              |
|---------------------|-------------------------------------------------------|
| 幽默（humor）       | 笑、開心、哈哈、趣、玩、放鬆、輕鬆、幽默             |
| 創意（creativity）  | 創意、設計、發明、靈感、想法、構思、創作、新          |
| 精確（precision）   | 分析、數據、測試、bug、修正、精確、檢查、校對         |
| 洞察（insight）     | 思考、發現、原因、洞察、理解、反思、觀察、領悟        |
| 耐心（patience）    | 等待、持續、練習、進步、耐心、堅持、規律、每天        |

> 比對方式：對日誌內容做字串包含搜尋，每命中一個關鍵詞 +1，當日同一屬性最多 +3。此比對在 **debounce 儲存時**執行，與 heartbeat cron 無關。

### AI 系統 Prompt 規格

- **預設 system prompt 模板**（動態插入寵物屬性）：
  ```
  你是「{pet.name}」，一隻{pet.species}。你的個性：幽默 {humor}、創意 {creativity}、精確 {precision}、洞察 {insight}、耐心 {patience}。
  請以符合角色的口吻，用繁體中文簡短回答（3–5 句）。不要跳脫角色。/no_think
  ```
  > ⚠️ **Qwen3 Non-thinking 控制**：system prompt 末尾加 `/no_think` 是官方建議作法，可抑制 `<think>...</think>` 推理區塊出現在回應中。`enable_thinking: false` 為無效參數，勿使用。若仍出現 `<think>` 片段，可在前端 `ai.ts` 接收串流時用 regex 過濾掉 `<think>[\s\S]*?</think>` 區塊。
- 若 `settings.system_prompt` 非空，以使用者自訂內容完全取代預設模板。
- 送入 AI 的對話歷史條數由 `settings.chat_history_limit` 控制（預設 20 條）。取**最後 N 筆**（user + assistant 混合計算）：`SELECT ... ORDER BY id DESC LIMIT N`，再反轉順序後送入 AI。

### UI 主題

- 支援深色／淺色手動切換，在設定頁 toggle 切換。
- `settings.theme`：`'dark'`（預設）| `'light'`
- 實作方式：切換時對 `<html>` 加／移 `class="dark"`，Tailwind 使用 `dark:` utilities。

### 日誌自動儲存
- 採 debounce 機制：停止輸入 **1 秒**後自動呼叫 `db.upsertJournal()`，無需手動儲存按鈕。
- `updated_at` 欄位每次儲存時更新。
- 日期統一用**本地時間**：`new Date().toLocaleDateString('sv')` 取得 `YYYY-MM-DD`。所有 `date` 欄位寫入及比較皆用此格式。

### 進化觸發流程（類寶可夢手動確認）
1. `evo_progress` 計算達 100 時，UI 顯示提示（「檢查進化」按鈕高亮/閃爍）。
2. 使用者主動點擊「檢查進化」按鈕。
3. 前端呼叫 `evolution.check()` 再次驗證條件（防止 race condition）。
4. 條件滿足 → 顯示進化動畫 → 寫入：`rarity +1`、`level +1`。
   進化完成後立即用**新 rarity 對應門櫺**重算 `evo_progress` 並寫入 DB（不強制設 0，結果自然承接上一階段累計）。
5. 條件不滿足（如進化期間未達標）→ 顯示提示說明差距。

### Heartbeat Action Handler（預設停用）
- **預設不排程**；步驟 11 Cron 排程 UI 完成後，使用者在排程頁面自行新增 cron task 呼叫此 action。
- **設計意圖**：參考 Orbit Agents 定時任務系統，獎勵使用者執行定時任務的好習慣。與日誌內容完全無關。
- `heartbeatAction()` 核心邏輯：
  1. 查詢 `heartbeat_logs WHERE date = today` — 若已有紀錄則直接回傳（防止重複計算）
  2. 所有 5 項屬性各 +1（`MIN(attr + 1, 100)`）
  3. INSERT INTO `heartbeat_logs`（date, result JSON `{humor:+1, creativity:+1, precision:+1, insight:+1, patience:+1}`, ran_at）
  4. `app_handle.emit("pet:updated", ())` 通知前端刷新
- PetPanel 使用 `listen("pet:updated", () => refetchPet())` 訂閱更新。
- **所有會修改 pet 狀態的 Rust command 皆須在結尾執行 `emit("pet:updated", ())`**。

### 傳說滿級行為（rarity = 4）
- `evolution.check()` 在 rarity = 4 時直接回傳，不執行進化。
- `evo_progress` 鎖定在 100，不再更新。
- 進化進度條區域改為顯示：
  ```
  ★ 傳說最高等級
  已對話 {chat_count} 次 ／ 日誌 {journal_days} 天
  ```
- 不顯示「檢查進化」按鈕。

### Settings Modal 規格
點擊寵物卡片右上角⚙齒輪開啟 Modal，包含以下設定項目：

| 設定項           | 元件類型      | 對應欄位                         |
|------------------|---------------|----------------------------------|
| 寵物名稱         | text input    | `pet.name`                       |
| AI 模式          | toggle        | `settings.ai_mode`               |
| 本地模型路徑     | text input    | `settings.model_path`（支援 HuggingFace model ID 如 `onnx-community/Qwen3-0.6B-ONNX`，或本機絕對路徑如 `C:\models\my-model`；僅在 AI 模式為「本地」時顯示） |
| Remote BaseURL   | text input    | `settings.remote_base_url`       |
| Remote API Key   | password input| `settings.remote_api_key`        |
| Remote Model     | text input    | `settings.remote_model`          |
| System Prompt    | textarea      | `settings.system_prompt`         |
| 聊天歷史條數     | number input  | `settings.chat_history_limit`    |
| 深色/淺色主題    | toggle        | `settings.theme`                 |
| 清除對話紀錄     | button        | 點擊後顯示確認對話框（「確定要清除所有對話紀錄嗎？此操作無法復原，且不影響進化進度計數。」），確認後**僅清空 `chat_messages` 表**；`pet.chat_count` 不重置（聊天記錄是顯示用途，`chat_count` 是成長計數，兩者獨立） |
| 筆記資料夾       | text + button | `settings.notes_folder`（顯示目前路徑 + `選擇資料夾` 按鈕；呼叫 `tauri-plugin-dialog` 取路徑後 invoke `set_notes_folder`） |

> ⚠️ API Key 以明文存入 SQLite，請勿截圖或將資料庫檔案上傳至雲端。

#### 本地模型切換行為
- 使用者修改「本地模型路徑」並按下 Enter / 失去焦點後，呼叫 `set_setting({ key: 'model_path', value })` 存入 DB。
- 前端 `ai.ts` 中的 Transformers.js pipeline 實例需**卸載並以新路徑重新初始化**；切換期間聊天輸入框鎖定，顯示「模型載入中…」提示。
- 有效值格式：
  - **HuggingFace model ID**（如 `onnx-community/Qwen3-0.6B-ONNX`）：首次使用自動下載快取，之後離線可用。
  - **本機絕對路徑**（如 `C:\Users\user\models\my-model`）：直接從磁碟載入，不發出網路請求。
- 若路徑無效或載入失敗，顯示錯誤提示並回退至上一個有效的 `model_path`（從 DB 重新讀取）。

### 記憶系統（Memory）
- UI 顯示「記憶 N」，值直接取 `chat_count`（等於 AI 回覆次數），反映對話累積深度。
- 已移除獨立 `memory_count` 欄位，避免雙欄位同步失漏問題。

### Tauri Invoke 命名規範

- 所有 Rust command 名稱使用 **`snake_case`**（如 `get_pet`、`save_journal`）
- 核心命令清單：

| Command | 參數 | 返回值 |
|---------|------|--------|
| `get_pet` | — | `Pet` |
| `update_pet` | `{ name?, ... }` | `()` |
| `hatch_pet` | — | `Pet` |
| `get_journals` | — | `Vec<JournalMeta>`（`{ id, date }`） |
| `get_journal` | `{ date }` | `Option<Journal>` |
| `save_journal` | `{ date, content }` | `()` |
| `delete_journal` | `{ id }` | `()` |
| `get_chat_messages` | — | `Vec<ChatMessage>` |
| `add_chat_message` | `{ role, content }` | `ChatMessage` |
| `clear_chat_messages` | — | `()` |
| `check_evolution` | — | `EvoResult`（`{ evolved, new_rarity }`） |
| `run_heartbeat` | — | `HeartbeatResult` |
| `get_setting` | `{ key }` | `Option<String>` |
| `set_setting` | `{ key, value }` | `()` |
| `get_notes` | — | `Vec<NoteSummary>`（`{ id, title, tags, updated_at }`） |
| `get_note` | `{ id }` | `Option<NoteDetail>`（含 `content`） |
| `create_note` | `{ title, content }` | `NoteDetail` |
| `save_note` | `{ id, title, content }` | `()` |
| `delete_note` | `{ id }` | `()` |
| `get_backlinks` | `{ target_type, target_id }` | `Vec<BacklinkItem>` |
| `set_notes_folder` | `{ path }` | 寫入 `settings.notes_folder`（前端先呼叫 `tauri-plugin-dialog` 取得資料夾路徑再傳入） |
| `get_todos` | — | `Vec<Todo>`（`ORDER BY is_done ASC, created_at DESC`：未完成在前，同狀態內最新建立在前） |
| `create_todo` | `{ title, priority }` | `Todo` |
| `toggle_todo` | `{ id }` | `()` |
| `update_todo` | `{ id, priority }` | `()` |
| `delete_todo` | `{ id }` | `()` |
| `get_cron_tasks` | — | `Vec<CronTask>` |
| `create_cron_task` | `{ name, cron_expr, action_type }` | `CronTask` |
| `toggle_cron_task` | `{ id }` | `()` |
| `delete_cron_task` | `{ id }` | `()` |
| `get_task_logs` | `{ task_id }` | `Vec<TaskLog>` |
| `run_cron_task` | `{ id }` | `()` |
| `get_contacts` | — | `Vec<Contact>` |
| `create_contact` | `{ name, company, role, email, phone, notes }` | `Contact` |
| `update_contact` | `{ id, name, company, role, email, phone, notes }` | `()` |
| `delete_contact` | `{ id }` | `()` |
| `get_interactions` | `{ contact_id }` | `Vec<Interaction>` |
| `create_interaction` | `{ contact_id, type, summary, happened_at, follow_up_date? }` | `Interaction` |
| `delete_interaction` | `{ id }` | `()` |

- 所有 command 回傳 `Result<T, String>`，前端統一用 `invoke<T>()` 並 catch error。
- **AI 串流完全在前端 JS 執行，不走 Tauri event bus**：`lib/ai.ts` 包裝函式 `sendChat(message, history, pet, onChunk, onDone, onStatus?)`，本地 Worker 模式與遠端 `streamText` 模式共用相同函式簽名。Tauri event bus（`emit` / `listen`）甲方 AI 不使用（前端 `emit` 對前端 `listen` 在 Tauri v2 不通；正確方向為 Rust → JS）。`send_chat` 不是 Rust command，已從上表移除。

### 任務連動（後期）
- 完成任務 → 屬性加成 + 進化進度推進

### CRM 系統（Phase B）

> 白板 Tab 已決定修改為 CRM Tab，Tab 區數量不變。

#### Schema（migration `005_add_crm.sql`）

```sql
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
  follow_up_date TEXT,   -- 非空 → 自動 INSERT INTO todos（標題「跟進：{contact.name}」）
  created_at     TEXT NOT NULL
);
-- ALTER TABLE pet ADD COLUMN last_crm_date TEXT
```

#### Rust Commands（`src-tauri/src/commands/crm.rs`）
- `get_contacts`, `create_contact`, `update_contact`, `delete_contact`
- `get_interactions`（by contact_id）, `create_interaction`, `delete_interaction`
- `create_interaction`：`follow_up_date` 非空 → `INSERT INTO todos`；`last_crm_date ≠ today` → `creativity +1` + `emit("pet:updated")`

#### 前端實作
- `src/lib/types.ts`：加 `Contact`、`Interaction` interface
- `src/lib/db.ts`：7 個 CRM invoke 封裝
- `src/components/CrmView/index.tsx`：三欄（聯絡人清單 ｜ 聯絡人詳情 ｜ 互動記錄）
- `src/components/TabBar/index.tsx`：`'whiteboard'` → `'crm'`，顯示 `📇 CRM`
- `src/App.tsx`：白板占位替換為 `<CrmView onTodoAdded={refetchTodos} />`

### 筆記與雙向連結系統

> 參考設計稿 4–8 及 [Hyday](https://hyday.web.app/) 設計，實作 local-first 知識連結功能。

#### 儲存策略
- **SQLite 主儲存**：`notes` 表存標題、內容、tags；`note_links` 做反向連結索引
- **同步輸出 .md 備份**：每次 `save_note` / `delete_note` 自動同步到 `settings.notes_folder` 資料夾；檔名為 `{sanitized_title}_{id}.md`（空格及特殊字元替換為 `-`，固定附加 `_{id}` 後綴，從根本上避免不同標題 sanitize 後檔名碰撞）
- 未設定 `notes_folder` 時，備份自動寫入 `{app_data_dir}/notes/` 預設路徑
- **日誌（`journals`）不輸出 .md 備份**：此為設計決策，日誌以 SQLite 為唯一儲存；如日後有需求再於 `save_journal` 補充 .md 輸出邏輯

#### `[[雙向連結]]` 語法規則
- 輸入 `[[` 時觸發 autocomplete overlay，列出所有 `notes.title` 及 `journals.date`（含 badge 區分類型）
- 選擇後插入 `[[完整標題]]` 或 `[[YYYY-MM-DD]]`
- 每次儲存時重新解析全文 → 更新 `note_links` 表（差異更新：先清除舊連結再插入新連結）
- **有效連結**：`target_ref` 能對應到真實 `notes.title` 或 `journals.date` 的才寫入索引

#### 反向連結（Backlinks）面板
- 位置：中欄編輯器底部折疊區（`<details>` 預設展開）
- 標題：`反向連結（N）`
- 每項：來源類型 badge（💬 日誌 / 📄 筆記）+ 來源標題 + 引用上下文摘要（前後 30 字）
- 點擊跳轉至來源文件：
  - 來源為**筆記**：切換至 [筆記] Sub-Tab，開啟對應 note（`setSelectedNote(id)`）
  - 來源為**日誌**：切換至 [日誌] Sub-Tab，跳至對應日期（`setSelectedDate(date)`）；等同點擊 JournalList 日期項目的相同行為

#### UI 整合：左欄 Tab 切換
- 現有左欄頂部加 `[日誌] [筆記]` Tab bar（樣式與現有一致）
- **日誌 Tab**：現有日期列表，行為完全不變
- **筆記 Tab**：`<NotesList>` 卡片式列表
  - 每張卡片：標題、tags badges、內容預覽前 50 字、更新時間
  - 頂部：搜尋框（標題即時過濾）+ `+ 新增筆記` 按鈕
  - 點擊卡片 → 中欄切換為筆記編輯模式（頂部 title input 可編輯，blur 時 rename）

#### ASCII 佈局示意（筆記模式）

```
┌──────────┬─────────────────────────┬──────────────────────┐
│ [日誌][筆記]│  [標題輸入框]            │  右上：寵物狀態卡片   │
│          │  Markdown 筆記編輯器    │  右下：AI 聊天視窗    │
│ 📄深度工作│                         │                      │
│ 📄產品設計│  ...內容...             │                      │
│ + 新增筆記│  ─────反向連結（2）────  │                      │
│          │  💬日誌 2026-04-02      │                      │
│          │  📄產品策略              │                      │
└──────────┴─────────────────────────┴──────────────────────┘
```

#### 寵物成長連動（insight 屬性）

| 觸發條件 | 加成 | 去重規則 |
|----------|------|----------|
| 當日首次建立或儲存筆記 | `insight +1` | `pet.last_note_date ≠ today` 才計分；計分後 `last_note_date = today` |

> **移除「每新增 1 條連結 +1」規則**：原設計每日上限 +3 需要額外計數器欄位，超出現有 `last_note_date` 單一日期欄位的能力；簡化為每日首次儲存筆記 +1，邏輯與 schema 完全對齊。所有操作後均 `emit("pet:updated", ())`。

#### title rename 處理
- 更改筆記標題時：以 Tauri fs `rename` 重命名舊 .md 檔案
- 舊標題 `[[...]]` 引用**不自動替換**（顯示提示提醒使用者手動檢查），避免批次改寫風險

#### CRM Tab（原白板 Tab）
- 決定將白板 Tab 直接替換為 **CRM 系統**，Tab 區數量不變，顯示 `📇 CRM`
- Tab 型別 `'whiteboard'` 改為 `'crm'`，內容待步驟 12 CRM 系統實作後啟用

---

## 開發優先順序

> **慣例**：每完成一個步驟，立即執行 `git add -A && git commit -m "步驟N: <描述>"` 儲存進度。

1. ✅ 需求確認 & 計劃
2. 🔲 專案骨架（Tauri + React + TS + Tailwind + SQLite）
3. 🔲 SQLite 初始化（migrations + seed 孵蛋資料）
   - Migration 執行順序：
     - `001_init.sql`：建立 `journals`、`chat_messages`、`heartbeat_logs`、`pet`、`settings` 表 + settings seed INSERT
     - `002_add_todos.sql`：建立 `todos` 表；`ALTER TABLE pet ADD COLUMN last_todo_date TEXT`（步驟 10 才加入）
     - `003_add_cron_tasks.sql`：建立 `cron_tasks`、`task_logs`（步驟 11 才加入）
     - `004_add_notes.sql`：建立 `notes`、`note_links` 表；`ALTER TABLE pet ADD COLUMN last_note_date TEXT`；`INSERT INTO settings(key,value) VALUES ('notes_folder','')` （步驟 13 才加入）
4. 🔲 日誌系統 UI（三欄式，Markdown 編輯 + 即時渲染）
5. 🔲 寵物面板 UI（屬性條、進化進度）
6. 🔲 本地 AI 對話（Transformers.js ONNX，右下聊天視窗）
   - Transformers.js pipeline **必須在 Web Worker 中初始化**（`src/workers/ai.worker.ts`），主執行緒透過 `postMessage` 通訊；若在主執行緒跑推理，UI 將在模型載入與 token 生成期間完全凍結
   - Worker 逆 token 產出時 `postMessage({ type: 'chunk', text })` → 主執行緒呼叫 `onChunk(text)` callback；生成完畢送 `{ type: 'done' }` → 呼叫 `onDone()`（不經 Tauri event bus）
7. 🔲 孵蛋首次體驗（蛋 → 孵化動畫）
   - 孵蛋期間顯示**全屏蛋畫面**（中央大蛋 emoji + 「點擊孵化」提示）；三欄主佈局、左欄、右欄寵物卡與聊天視窗**全部隱藏**
   - `pet` 不存在時日誌與 AI 聊天**不可操作**（UI 互鎖）；孵化完成後以淡入動畫切換至三欄主佈局（300ms 過渡）
8. 🔲 Heartbeat Action Handler（預設停用）
   - 實作 `heartbeatAction()` 函式（所有 5 項屬性各 +1）；與日誌內容**完全無關**，`journal_days` 由日誌 debounce 儲存負責
   - 不自動排程；由步驟 11 Cron 排程 UI 讓使用者自行設定 cron 觸發
   - 不改動三欄式 UI
9. 🔲 進化檢查邏輯（類寶可夢手動確認）
   - `evo_progress` 達 100 → 高亮「檢查進化」按鈕
   - 使用者點擊 → 驗證條件 → 進化動畫 → `rarity+1, level+1`；進化後立即以**新 rarity 對應門檻**重算 `evo_progress`（不強制歸零，承接累計值）
10. 🔲 Todo 待辦事項 UI（設計稿-7）
    - **主 Tab bar 架構**（左+中欄頂部；右欄寵物卡片 + AI 聊天**永遠可見**，不受 Tab 切換影響）：
      - `[日誌/筆記]`（預設）：左欄顯示 `[日誌][筆記]` Sub-Tab，中欄為 Markdown 編輯器
      - `[✅ 任務]`：左+中合併為全幅 Todo 列表，無左欄日期列表
      - `[📋 排程]`：Cron 排程 UI（步驟 11 實作）
      - `[🖊 白板]`：佔位，點擊顯示「即將推出」
    - 新增 migration `002_add_todos.sql`（`todos` 表、`ALTER TABLE pet ADD COLUMN last_todo_date TEXT`）
    - 新增 `src-tauri/src/commands/todos.rs`（`get_todos`、`create_todo`、`toggle_todo`、`update_todo`、`delete_todo`）
    - UI：全幅卡片列表（Tasks Tab 佔滿左+中區域，無左欄日期列表）
      - 每卡片：□ 勾選框 + 任務名稱 + priority badge（`High` = 紅色文字；`Normal` 不顯示）
      - 完成狀態：綠色實心 ✓ + 文字刪除線，完成項目沉至列表下方
      - 頂部：文字輸入列 + `+ 新增`（Enter / 按鈕確認，預設 priority = `normal`）
      - 右鍵選單：設為 High / 刪除
    - 寵物成長：完成 todo（`is_done` 0→1）時，若 `pet.last_todo_date ≠ today` → `patience +1`、`last_todo_date = today`（每日第一次完成 +1，當日後續完成不再計分；單一日期欄位已足夠去重，無需計數器）+ `emit("pet:updated")`
    - `toggle_todo` 反向操作（1→0）：`done_at = NULL`，**`patience` 不扣分**（避免懲罰誤操作）
11. 🔲 Cron 排程任務 UI（設計稿-3，原步驟 10）
    - 主視圖頂部 Tab 新增 `📋 排程` 選項
    - 排程管理：三欄介面（Cron 列表 | 詳情 | Execution Logs），參考 Orbit Agents 設計稿-3
    - 新增 migration `003_add_cron_tasks.sql`：`cron_tasks` 表 + `task_logs` 表
    - Schema：
      ```sql
      CREATE TABLE cron_tasks (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT    NOT NULL,
        cron_expr   TEXT    NOT NULL,
        action_type TEXT    NOT NULL,  -- 目前僅實作 'heartbeat'；'reminder'（顯示系統通知 + 自訂文字）與 'custom' 為後期功能，Rust 端收到未定義的 action_type 應 log 警告後 skip，不回傳 error
        is_enabled  INTEGER NOT NULL DEFAULT 1,
        last_run_at TEXT,
        created_at  TEXT    NOT NULL
      );
      CREATE TABLE task_logs (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id    INTEGER NOT NULL REFERENCES cron_tasks(id),
        status     TEXT    NOT NULL,  -- 'success' | 'error'
        result     TEXT,
        ran_at     TEXT    NOT NULL
      );
      ```
A1. ✅ Tray Icon 系統匣（Phase A1）（commit `35ca229`）
    - Tauri v2 內建 `features = ["tray-icon"]`（非獨立 plugin，`tauri::tray` 模組）
    - `src-tauri/src/lib.rs`：TrayIconBuilder + `default_window_icon()` + 右鍵選單（顯示 EdgePet / 結束）+ `on_window_event` CloseRequested → `window.hide()`
A2. ✅ Cron 自動執行（Phase A2）（commit `35ca229`）
    - `pnpm add cron-parser`（v5，`CronExpressionParser.parse()` API）
    - 新建 `src/hooks/useCronRunner.ts`：`setInterval` 60s + `last_run_at` 精度到分鐘防重複
    - `src/App.tsx`：掛載 `useCronRunner(cronTasks)`
12. ✅ CRM 系統（Phase B）（commit `b88a90a`）
    - 資料層：新增 migration `005_add_crm.sql`（contacts、interactions 表 + last_crm_date）
    - Rust：`src-tauri/src/commands/crm.rs`（CRUD + follow_up todo 自動建立 + creativity +1/日）
    - 前端：Contact/Interaction 型別 + db.ts + CrmView 三欄 + TabBar 白板→CRM
13. ✅ 筆記系統 + 雙向連結（commit `c7001ad`）
14. ✅ 伙伴系統 = 寵物聊天（步驟 6 `ChatWindow` 已完成，無需額外實作）

---

## 打包發布

- 目標：Windows 免安裝可攜版
- 正式安裝檔：`pnpm tauri build --bundles nsis` 產出 `.exe` 安裝包（NSIS）
- Portable 版本：手動 zip `src-tauri/target/release/<app>.exe` 與 `data/` 資料夾，放在同一層即可攜帶執行（Tauri v2 無 `bundle portable` 子命令）
- 所有 SQLite 資料庫與筆記備份存放於執行檔同層 `data/` 資料夾
- **ONNX 模型**：首次啟動需網路連線下載（約 600 MB），由 Transformers.js 自動快取於**瀏覽器 Cache API / OPFS**（路徑由瀏覽器底層管理，與 `data/` 目錄無關），之後完全離線可用；Settings UI 應顯示下載進度

---

## 備注
- WebGPU 加速可選，CPU fallback 保底，確保低階 Windows 機器可跑
- 本地 AI 走 Transformers.js pipeline（CPU ONNX）；遠端 AI 走 Vercel AI SDK `streamText`；切換只需改 `ai.ts` 呼叫路徑，Tauri event 頻道不變
- 日誌編輯器使用 `@uiw/react-md-editor`（WYSIWYG）；底層 CodeMirror 需要動態程式碼執行，需在 `tauri.conf.json` 的 `security.csp` 加入 `"script-src 'self' 'unsafe-eval'"`，否則編輯器在 WebView2 下白屏無法渲染
- 視窗行為確定使用 Tray Icon（最小化到系統匣），已列入技術棧
- `remote_api_key` 以明文存於 SQLite `settings` 表，開發期可接受；後期可升級 `tauri-plugin-stronghold`
