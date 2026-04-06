# 🐾 EdgePet — Windows 桌面 AI 寵物

> 透過寫日誌、建立筆記、完成任務，讓你的桌面寵物慢慢升級進化。  
> 所有 AI 推理均可**完全在本機離線**執行，資料永不離開你的電腦。

---

## 目錄

- [專案特色](#專案特色)
- [技術棧](#技術棧)
- [AI 輔助開發](#ai-輔助開發)
- [系統需求](#系統需求)
- [快速開始](#快速開始)
- [本地 AI 使用說明](#本地-ai-使用說明)
- [寵物成長系統](#寵物成長系統)
- [功能模組](#功能模組)
- [資料儲存位置](#資料儲存位置)
- [License](#license)
- [感謝](#感謝)

---

## 專案特色

| 特色 | 說明 |
|------|------|
| 🤖 **完全離線 AI** | 內建 Transformers.js + ONNX Runtime，首次下載模型後即可斷網使用 |
| 📊 **生成式 UI Widget** | AI 可在聊天訊息中即時生成互動 SVG 圖表 |
| 🐾 **桌面寵物成長** | 5 種屬性（幽默感 / 創意力 / 精準度 / 洞察力 / 耐心）× 5 稀有度進化 |
| 📔 **Markdown 日誌** | 所見即所得編輯器，支援 `[[雙向連結]]` 與 `#標籤` |
| 📝 **筆記系統** | 卡片式筆記，雙向連結 BacklinksPanel 自動追蹤引用 |
| ✅ **任務管理** | 高優先 / 普通 Todo 清單，完成任務提升寵物耐心值 |
| ⏰ **Cron 排程** | 可視化排程任務，支援 heartbeat 自動執行 |
| 👥 **CRM 聯絡人** | 聯絡人 + 互動記錄，填入跟進日期自動建立 Todo |
| 🖥️ **系統匣常駐** | 關閉視窗後仍在系統匣運行，Cron 排程持續背景執行 |
| 💾 **資料完全本機** | SQLite 資料庫 + Markdown 純文字備份，無雲端同步 |

---

## 技術棧

### 應用框架

| 技術 | 版本 | 說明 |
|------|------|------|
| [Tauri](https://v2.tauri.app/) | v2 | Rust 後端 + Edge WebView2，Windows 原生應用 |
| [React](https://react.dev/) | 19 | 前端 UI 框架 |
| [TypeScript](https://www.typescriptlang.org/) | 5 | 型別安全 |
| [TailwindCSS](https://tailwindcss.com/) | v4 | Utility-first CSS |
| [Vite](https://vitejs.dev/) | v6 | 前端建置工具 |

### 本地 AI

| 技術 | 說明 |
|------|------|
| [Transformers.js](https://huggingface.co/docs/transformers.js) | 在瀏覽器 / WebView2 中執行 ONNX 模型推理 |
| [ONNX Runtime Web](https://onnxruntime.ai/) | CPU 模式推理引擎 |
| [Web Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) | 推理工作獨立執行緒，不阻塞 UI |
| `onnx-community/Qwen3-0.6B-ONNX` | 預設模型（q4 量化，約 877 MB） |

### 資料層

| 技術 | 說明 |
|------|------|
| [SQLite](https://www.sqlite.org/) via `sqlx` | 本機資料庫（日誌、筆記、寵物狀態、CRM⋯） |
| Markdown 備份 | 日誌 / 筆記 / CRM 同步輸出為 `.md` 純文字檔案 |

### 其他前端套件

| 套件 | 說明 |
|------|------|
| [`@uiw/react-md-editor`](https://github.com/uiwjs/react-md-editor) | WYSIWYG Markdown 編輯器 |
| [`cron-parser`](https://github.com/harrisiirak/cron-parser) | Cron 表達式解析 |

---

## AI 輔助開發

本專案全程採用 **GitHub Copilot Pro**（VS Code 擴充功能）搭配 **Claude Sonnet 4.6** 模型進行 AI 協同開發，使用多代理人（Multi-Agent）架構，由主協調者依任務性質動態呼叫專責子代理人。

### 開發工具

| 工具 | 說明 |
|------|------|
| [GitHub Copilot Pro](https://github.com/features/copilot) | VS Code AI 程式設計助理，提供即時程式碼補全與對話式開發 |
| Claude Sonnet 4.6 | GitHub Copilot 底層採用的 Anthropic 語言模型 |

### AI 代理人架構（Multi-Agent）

開發過程共使用 **9 個 AI 代理人**各司其職，複合任務遵循 `ep-planner → ep-developer → ep-reviewer` 標準流程：

| # | 代理人 | 角色 | 負責範圍 |
|---|--------|------|----------|
| 1 | **主協調者**（edgepet-dev） | 統籌規劃、任務委派 | 分析需求、選擇合適子代理人、整合各方成果 |
| 2 | `ep-planner` | 需求分析師 | 分析功能需求、拆解任務步驟、產出實作藍圖 |
| 3 | `ep-developer` | 全端工程師 | 實作 React 元件、Rust Tauri commands、TypeScript hooks（TDD 工作流） |
| 4 | `ep-reviewer` | 程式碼審查員 | 審查程式碼品質、OWASP 安全弱點、型別正確性 |
| 5 | `ep-debugger` | 除錯專家 | 修復 Build 錯誤、TypeScript 型別錯誤、Rust 編譯錯誤、執行期崩潰 |
| 6 | `ep-optimizer` | 效能優化師 | 重構程式碼、優化 React 效能、精簡 SQLite 查詢、消除冗餘邏輯 |
| 7 | `ep-db` | 資料庫工程師 | SQLite Schema 設計、Migrations 撰寫、CRUD 指令實作 |
| 8 | `ep-ai` | AI 整合工程師 | Transformers.js / ONNX 整合、Vercel AI SDK 串流、離線推理 Web Worker |
| 9 | `ep-ui` | UI／UX 設計師 | TailwindCSS 樣式、三欄式佈局、主題切換、動畫效果、無障礙設計 |

---

## 系統需求

- **作業系統**：Windows 10 / 11（需 [WebView2 執行環境](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)，Windows 11 已內建）
- **Rust toolchain**（開發 / 建置需要）：請至 [rustup.rs](https://rustup.rs/) 安裝
- **Node.js** 及 **pnpm**：`npm install -g pnpm`
- **本地 AI 初次執行**：需要網路下載約 **877 MB** 模型（之後可完全離線）

---

## 快速開始

```powershell
# 1. 安裝依賴
pnpm install

# 2. 開發模式（Vite hot reload）
pnpm tauri dev

# 3. 生產建置（Windows 免安裝可攜版）
pnpm tauri build
```

> **首次執行**會顯示「孵蛋」畫面，點擊蛋完成孵化後進入主介面。

### 重置資料庫（從孵蛋畫面重新開始）

```powershell
Remove-Item -Force "src-tauri\target\debug\data\edgepet.db" -ErrorAction SilentlyContinue
```

---

## 本地 AI 使用說明

EdgePet 內建**完全離線**的 AI 對話，無需 API Key 或網路連線（首次除外）。

### 使用步驟

1. 點選右上角 ⚙ 開啟設定
2. **AI 模式** 切換到「本地」
3. 點「重新載入 Worker」，聊天視窗會顯示下載進度
4. 模型下載完成後即可離線對話

### 模型資訊

| 項目 | 說明 |
|------|------|
| 模型名稱 | `onnx-community/Qwen3-0.6B-ONNX`（Qwen3 0.6B 參數） |
| 量化方式 | q4（4-bit 量化） |
| 下載大小 | 約 **877 MB**（首次需網路，之後完全離線） |
| 推理速度 | 一般 CPU 約 **2～5 tokens/秒**（正常現象，詳見下方說明） |

### 模型快取位置

模型由 WebView2（Edge Chromium 核心）透過 Cache Storage API 管理，**無法直接複製模型檔案**：

```
C:\Users\{你的使用者名稱}\AppData\Local\studio.yijia.edgepet\EBWebView\Default\Service Worker\CacheStorage\
```

**搬移到新電腦（免重新下載）：**

```powershell
# 原機器：複製整個 WebView2 profile
Copy-Item -Recurse `
  "$env:LOCALAPPDATA\studio.yijia.edgepet\EBWebView\Default" `
  "D:\備份\EdgePet-WebView-Default"

# 新機器：貼入對應位置（確保 EdgePet 已完全關閉）
Copy-Item -Recurse `
  "D:\備份\EdgePet-WebView-Default" `
  "$env:LOCALAPPDATA\studio.yijia.edgepet\EBWebView\Default"
```

### 為什麼速度比較慢？

本地 AI 採用 **CPU-only + WebView2/JavaScript** 推理環境，無 GPU 加速：

- CPU 每次生成一個 token 需要大量矩陣計算
- WebAssembly 環境效能約為原生 C++/Python 的 30～60%
- 0.6B 參數模型在一般筆電 CPU 上約 2～5 tokens/秒，50～100 tokens 的回覆需 10～30 秒

這是所有本地 CPU 推理的共通限制，非程式錯誤。若需要更快速的回覆，可在設定中改用**遠端 API 模式**。

> **隱私保障**：本地模式下，所有對話內容僅在你的裝置上處理，絕不傳送至任何伺服器。

---

## 寵物成長系統

### 5 大屬性

| 屬性 | 觸發方式 |
|------|----------|
| 幽默感（Humor） | 日誌中包含「開心」「放鬆」等關鍵詞；每日心跳 +1 |
| 創意力（Creativity） | 日誌關鍵詞「創意」「靈感」；新增 CRM 互動記錄；每日心跳 +1 |
| 精準度（Precision） | 日誌關鍵詞「測試」「分析」「bug」；每日心跳 +1 |
| 洞察力（Insight） | 每日首次儲存筆記 +1；每日心跳 +1 |
| 耐心（Patience） | 完成 Todo 任務（首次當天）+1；每日心跳 +1 |

### 進化稀有度

| 階段 | 顯示 | 累計日誌天數 | 累計對話次數 |
|------|------|:---:|:---:|
| 普通 | ★ | — | — |
| 非凡 | ★★ | 7 | 20 |
| 稀有 | ★★★ | 20 | 60 |
| 史詩 | ★★★★ | 45 | 120 |
| 傳說 | ★★★★★ | 90 | 200 |

> 日誌天數與對話次數進化後**不重置**，為累計總值。

---

## 功能模組

```
主介面（三欄式佈局）
├── 📔 日誌 Tab
│   ├── [日誌] Sub-Tab：日期清單 + Markdown 編輯器（含 [[]] 自動補全）
│   └── [筆記] Sub-Tab：筆記卡片清單 + 筆記編輯器
│       └── BacklinksPanel（折疊式反向連結）
├── ✅ Tasks Tab：Todo 清單（高優先 / 普通 / 已完成）
├── ⏰ Schedule Tab：Cron 排程（任務清單 ｜ 詳情 ｜ 執行記錄）
├── 👥 CRM Tab：聯絡人管理（聯絡人清單 ｜ 詳情 ｜ 互動時間線）
├── 🐾 PetPanel（右上）：屬性條 + 進化進度 + ⚙ 設定
└── 💬 ChatWindow（右下）：AI 串流對話 + 生成式 SVG Widget
```

### 生成式 UI Widget

當 AI 以特定格式輸出 SVG 時，聊天視窗會自動渲染成互動圖表：

````
```show-widget
{"title":"pet_stats","widget_code":"<svg>...</svg>"}
```
````

圖表在 `sandbox` iframe 中渲染，完全**封鎖外部網路請求**，安全可靠。

---

## 資料儲存位置

所有資料存放於執行檔旁的 `data/` 目錄：

```
edgepet.exe（或 tauri dev 模式下的 target/debug/）
└── data/
    ├── edgepet.db          ← SQLite 資料庫
    ├── journals/
    │   └── YYYY-MM-DD.md   ← 日誌 Markdown 備份
    ├── notes/
    │   └── {title}_{id}.md ← 筆記 Markdown 備份
    └── crm/
        └── {name}_{id}.md  ← CRM 聯絡人 Markdown 備份
```

---

## License

本專案採用**雙重授權模式**：

### 個人、研究與非營利用途（免費）

可免費使用、檢視與修改原始碼，亦可發布修改版，但必須：

- 保留著作權聲明與本授權條款
- 公開修改後的原始碼

### 商業用途（需授權）

商業用途（包含公司內部使用、對外銷售產品、SaaS 服務等）需事先取得**書面商業授權**。

詳細條款請見根目錄之 [LICENSE](./LICENSE) 檔案。

**如需商業授權，請聯繫 乙仔：**

- X（Twitter）：[@Yizai_Wu](https://x.com/Yizai_Wu)

---

## 感謝

- [Tauri](https://tauri.app/) — 讓 Rust + WebView2 成為現實的優秀框架
- [Transformers.js](https://github.com/xenova/transformers.js) — 在瀏覽器執行 AI 模型的魔法
- [Hugging Face](https://huggingface.co/) — 提供開放的 ONNX 量化模型（`onnx-community/Qwen3-0.6B-ONNX`）
- [uiwjs/react-md-editor](https://github.com/uiwjs/react-md-editor) — 順手的 Markdown 所見即所得編輯器
- [Vercel AI SDK](https://github.com/vercel/ai) — 簡潔的串流 AI 介面
- [GitHub Copilot Pro](https://github.com/features/copilot)（Claude Sonnet 4.6）— 全程 AI 協同開發，9 個專責代理人協作完成本專案

---

<div align="center">
  Made with ❤️ by <a href="https://x.com/Yizai_Wu">乙仔</a>
</div>
