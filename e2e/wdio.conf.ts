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
import type { Frameworks } from '@wdio/types';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, type ChildProcess } from 'child_process';
import { writeFileSync, readFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { generateReport, type TestCaseResult } from './generate-report';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APP_BIN = path.join(ROOT, 'src-tauri', 'target', 'debug', 'edgepet.exe');

let tauriDriver: ChildProcess | undefined;
let viteDevServer: ChildProcess | undefined;
const TEMP_RESULTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '.temp-results.json');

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
  mochaOpts: { timeout: 60000 },

  // ── 等待 Tauri app 冷啟動 ─────────────────────────────────────────────
  waitforTimeout: 15000,

  // ── Reporter ──────────────────────────────────────────────────────────
  reporters: ['spec'],

  // ── Hooks：啟動 / 停止 tauri-driver ───────────────────────────────────
  onPrepare: async () => {
    // 啟動 Vite dev server（edgepet.exe debug build 使用 devUrl: localhost:1420）
    viteDevServer = spawn('pnpm', ['dev'], {
      cwd: ROOT,
      stdio: 'pipe',
      shell: true,
    });
    // 等 Vite 完全啟動（通常 2-4 秒）
    await new Promise<void>(resolve => setTimeout(resolve, 5000));
    // 啟動 tauri-driver
    tauriDriver = spawn(
      'tauri-driver',
      ['--native-driver', 'C:\\dev\\drivers\\edge\\msedgedriver.exe'],
      { stdio: 'inherit' },
    );
  },

  afterTest(
    test: Frameworks.Test,
    _context: unknown,
    result: Frameworks.TestResult,
  ) {
    // afterTest 在 worker 進程，onComplete 在 launcher 進程，需用 JSON 檔傳遞
    const existing: TestCaseResult[] = existsSync(TEMP_RESULTS)
      ? JSON.parse(readFileSync(TEMP_RESULTS, 'utf-8'))
      : [];
    existing.push({
      suite: path.basename(test.file ?? 'unknown'),
      title: test.title,
      passed: result.passed,
      duration: result.duration ?? 0,
      error: result.error?.message,
    });
    mkdirSync(path.dirname(TEMP_RESULTS), { recursive: true });
    writeFileSync(TEMP_RESULTS, JSON.stringify(existing));
  },

  onComplete: async () => {
    tauriDriver?.kill();
    viteDevServer?.kill();
    if (existsSync(TEMP_RESULTS)) {
      try {
        const testResults: TestCaseResult[] = JSON.parse(readFileSync(TEMP_RESULTS, 'utf-8'));
        unlinkSync(TEMP_RESULTS);
        if (testResults.length > 0) {
          const resultsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'results');
          const reportPath = await generateReport(testResults, resultsDir);
          console.log(`\n📄 測試報告已生成：${reportPath}\n`);
        }
      } catch (err) {
        console.error('⚠ 測試報告生成失敗：', err);
      }
    }
  },
};
