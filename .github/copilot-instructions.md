# EdgePet 專案指南

EdgePet 是 Windows 桌面寵物應用程式：使用者透過寫日誌、與 AI 對話讓寵物慢慢升級進化。
詳細規格見 [EdgePet_開發規格.txt](../EdgePet_開發規格.txt)，開發計劃見 [plan.md](../plan.md)。

---

## 技術棧

| 層次 | 技術 |
|------|------|
| Framework | Tauri（Edge WebView2，Windows 原生） |
| Frontend | React + TypeScript + TailwindCSS |
| Data Storage | SQLite（`tauri-plugin-sql`） |
| Scheduling | Rust `tokio::time` + `cron` crate（`src-tauri` 自實作，無第三方 Tauri 排程插件） |
| Local AI | Transformers.js + ONNX Runtime（CPU 模式）+ 模型：`onnx-community/Qwen3-0.6B-ONNX`（首次啟動需網路下載～600MB，快取後完全離線） |
| Remote AI | `@ai-sdk/openai`（OpenAI-compatible，讀取 SQLite `settings` 表） |
| AI 介面 | Vercel AI SDK `streamText`（**僅遠端模式**）；本地 ONNX 模式按 Worker callback 逆 token 回傳；兩者共用 `sendChat(message, onChunk, onDone)` 函式簽名，不經 Tauri event bus |
| Markdown 編輯器 | `@uiw/react-md-editor`（WYSIWYG 所見即所得） |
| 視窗管理 | Tauri Tray API（最小化到系統匣） |
| Build | Vite + Tauri |
| 發布 | Windows 免安裝可攜版（`pnpm tauri build --bundles nsis`；portable = zip `target/release/<app>.exe` + `data/`） |

---

## 架構概覽

```
src/
├── components/
│   ├── JournalList/      # 左欄：日期列表
│   ├── JournalEditor/    # 中欄：Markdown 編輯器（即時渲染）
│   ├── PetPanel/         # 右上：寵物狀態卡（屬性條、進化進度）
│   └── ChatWindow/       # 右下：AI 串流聊天視窗
├── hooks/                # 共用 React hooks（usePet, useJournal, useChat）
├── lib/
│   ├── db.ts             # SQLite CRUD 封裝（透過 tauri-plugin-sql）
│   ├── ai.ts             # Transformers.js + Vercel AI SDK 入口
│   └── evolution.ts      # 進化條件計算邏輯
└── App.tsx               # 三欄式主佈局

src-tauri/
├── src/
│   ├── main.rs           # Tauri 主進程
│   ├── commands/         # Rust Tauri commands（DB, cron）
│   └── migrations/       # SQLite migration SQL 檔案
└── tauri.conf.json
```

**三欄式佈局**（設計稿 1 為唯一參考）：
- 左欄：日期列表，點選切換日誌
- 中欄：Markdown 日誌編輯器（所見即所得）
- 右上：寵物狀態縮略卡（圖示、等級、屬性條）
- 右下：與寵物 AI 的聊天視窗（串流回應）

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
  date   TEXT NOT NULL,  -- YYYY-MM-DD
  result TEXT,           -- JSON：{humor:+2, ...}
  ran_at TEXT NOT NULL
);

-- 寵物資料（單筆，id=1）
CREATE TABLE pet (
  id           INTEGER PRIMARY KEY DEFAULT 1,
  name         TEXT    NOT NULL DEFAULT '小龍',
  species      TEXT    NOT NULL DEFAULT '龍',
  rarity       INTEGER NOT NULL DEFAULT 0,   -- 0普通 1非凡 2稀有 3史詩 4傳說
  level        INTEGER NOT NULL DEFAULT 1,   -- 孵化後=1，每次進化+1，最高5
  humor        INTEGER NOT NULL DEFAULT 10  CHECK(humor        BETWEEN 0 AND 100),
  creativity   INTEGER NOT NULL DEFAULT 10  CHECK(creativity   BETWEEN 0 AND 100),
  precision    INTEGER NOT NULL DEFAULT 10  CHECK(precision    BETWEEN 0 AND 100),
  insight      INTEGER NOT NULL DEFAULT 10  CHECK(insight      BETWEEN 0 AND 100),
  patience     INTEGER NOT NULL DEFAULT 10  CHECK(patience     BETWEEN 0 AND 100),
  evo_progress         INTEGER NOT NULL DEFAULT 0,
  chat_count           INTEGER NOT NULL DEFAULT 0,  -- 同時作為「記憶 N」UI 顯示值
  journal_days         INTEGER NOT NULL DEFAULT 0,
  last_journal_date    TEXT,               -- 日誌 debounce 去重用
  created_at           TEXT    NOT NULL
);
```

---

## 核心慣例

### Tauri 通訊
- 前端透過 `@tauri-apps/api/core` 的 `invoke()` 呼叫 Rust commands
- **Command 命名規範**：一律用 `snake_case`（如 `get_pet`、`save_journal`、`run_heartbeat`）；詳細命令清單見 `plan.md` Tauri Invoke 命名規範章節
- DB 操作統一走 `src/lib/db.ts` 封裝，不在元件中直接 `invoke` SQL
- **Rust 修改 pet 狀態後必須 `app_handle.emit("pet:updated", ())`**；前端 `PetPanel` 以 `listen("pet:updated", () => refetchPet())` 訂閱，所有修改 pet 的 command 皆須遵循此慣例
- **AI 串流**：`lib/ai.ts` 匯出 `sendChat(message, onChunk, onDone)`，ChatWindow 轉入 callback 遞字尊接收；本地 Worker / 遠端 `streamText` 共用相同簽名。不經 Tauri event bus（Tauri v2 前端 `emit` 不能被前端 `listen` 收到）

### 本地 AI / 外部 AI（雙模式）
- `src/lib/ai.ts` 是唯一 AI 入口，支援兩種模式：
  - **本地 ONNX**：Transformers.js + ONNX Runtime，CPU 模式，模型放 `data/models/`；Worker 逆 token `postMessage` → 主執行緒呼叫 `onChunk` callback，**不經 `streamText`**
  - **遠端 OpenAI-compatible**：`@ai-sdk/openai` + 自訂 `baseURL` / `apiKey` / `model`，設定從 SQLite `settings` 表讀取；經由 Vercel AI SDK **`streamText`** 發送，逆 chunk `onChunk` callback
- 兩種模式共用 `sendChat(message, onChunk, onDone)` 函式簽名；切換只需改 `ai.ts` 路徑，不使用 Tauri event bus
- `remote_api_key` 只在 Rust 端讀取後直接傳給 HTTP 請求，絕不 expose 到前端 log
- AI 模式設定掛載於 PetPanel ⚙ 設定齒輪，不影響三欄佈局

### 寵物成長觸發點
- **日誌儲存（debounce）**：停止輸入 1 秒後自動儲存；若 `pet.last_journal_date ≠ today`，立即 `journal_days +1`、`last_journal_date = today`（不依賴 heartbeat cron）。同次儲存也執行關鍵詞比對，命中對應屬性 +1（每屬性每天上限 +3，以 `last_journal_date` 去重，同天多次儲存不重複計分）。日期統一用 `new Date().toLocaleDateString('sv')` 取本地 `YYYY-MM-DD`。
- **AI 對話**：每次 AI 回覆後立即 `chat_count +1`、重算 `evo_progress` 存 DB、`emit("pet:updated", ())`。進化完成後用新 rarity 對應門檻重算（不強制設 0）。
- **heartbeat**：預設停用，由使用者在 Tasks UI 設定 cron 觸發（Rust `tokio::time` + `cron` crate 自實作）；觸發後對寵物所有 5 項屬性各 +1（獎勵執行定時任務的習慣）；**與日誌內容完全無關**；每日執行前先查 `heartbeat_logs` 去重，當日已執行則直接 return。
- 進化條件同時需滿足日誌天數與對話次數（見 `src/lib/evolution.ts`）。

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
- 首次開啟顯示「蛋」畫面 → 點擊孵化 → 以時間戳 hash 決定物種與稀有度機率（普通 60% / 非凡 25% / 稀有 10% / 史詩 4% / 傳說 1%）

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

## 開發優先順序

> **慣例**：每完成一個步驟，立即執行 `git add -A && git commit -m "步驟N: <描述>"` 儲存進度。

目前進度（依 `plan.md`）：
1. ✅ 需求確認 & 計劃
2. 🔲 專案骨架（Tauri + React + TS + Tailwind + SQLite）
3. 🔲 SQLite 初始化（migrations + 孵蛋 seed）
4. 🔲 日誌系統 UI（三欄式）
5. 🔲 寵物面板 UI
6. 🔲 本地 AI 對話（Transformers.js ONNX）
7. 🔲 孵蛋首次體驗
8. 🔲 Heartbeat Action Handler（預設停用，實作 `heartbeatAction()`，由 Tasks UI 設定 cron 觸發）
9. 🔲 進化檢查邏輯（evo_progress=100 → 高亮按鈕 → 使用者手動確認 → rarity+1, level+1）
10. 🔲 任務系統 UI（Tasks 頁面，Tab 切換，參考設計稿-3）
11. 🔲 CRM / 知識連結（後期）
