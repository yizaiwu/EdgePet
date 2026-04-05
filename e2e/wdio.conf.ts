/**
 * EdgePet E2E 測試設定
 *
 * 前置條件：
 *   1. cargo install tauri-driver
 *   2. pnpm tauri build（或 cargo build）產生 target/debug/edgepet.exe
 *
 * 執行：pnpm e2e
 *
 * 參考：https://v2.tauri.app/develop/tests/webdriver/
 */
import type { Options } from '@wdio/types';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, type ChildProcess } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APP_BIN = path.join(ROOT, 'src-tauri', 'target', 'debug', 'edgepet.exe');

let tauriDriver: ChildProcess | undefined;

export const config: Options.Testrunner = {
  // ── Runner ────────────────────────────────────────────────────────────
  runner: 'local',
  autoCompileOpts: {
    autoCompile: true,
    tsNodeOpts: { project: path.join(ROOT, 'tsconfig.json'), transpileOnly: true },
  },

  // ── 測試路徑 ──────────────────────────────────────────────────────────
  specs: ['./specs/**/*.spec.ts'],
  exclude: [],

  // ── 能力（tauri-driver 作為 WebDriver server） ────────────────────────
  capabilities: [
    {
      // tauri-driver 預設監聽 4444
      'appium:app': APP_BIN,
      browserName: '',
      'tauri:options': {
        application: APP_BIN,
      },
    } as WebdriverIO.Capabilities,
  ],

  // ── 連線至 tauri-driver ───────────────────────────────────────────────
  hostname: '127.0.0.1',
  port: 4444,

  // ── Framework ─────────────────────────────────────────────────────────
  framework: 'mocha',
  mochaOpts: { timeout: 30000 },

  // ── Reporter ──────────────────────────────────────────────────────────
  reporters: ['spec'],

  // ── Hooks：啟動 / 停止 tauri-driver ───────────────────────────────────
  onPrepare: () => {
    tauriDriver = spawn('tauri-driver', [], { stdio: 'inherit' });
  },

  onComplete: () => {
    tauriDriver?.kill();
  },
};
