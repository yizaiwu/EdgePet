/**
 * src/lib/ai.ts
 * EdgePet AI 唯一入口，支援雙模式：
 *   - 本地 ONNX（Transformers.js，透過 Web Worker）
 *   - 遠端 OpenAI-compatible（Vercel AI SDK streamText）
 */

import { getSetting } from './db';
import type { Pet } from './types';

let worker: Worker | null = null;

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(
      new URL('../workers/ai.worker.ts', import.meta.url),
      { type: 'module' },
    );
  }
  return worker;
}

/** 強制終止並重建 Worker（切換本地模型路徑時呼叫） */
export function reloadWorker(): void {
  if (worker) { worker.terminate(); worker = null; }
}

/**
 * 建置 system prompt。
 * 若 customPrompt 非空則完全取代預設模板。
 * aiMode === 'remote' 時在末尾追加 show-widget 格式說明。
 */
function buildSystemPrompt(pet: Pet, customPrompt: string, aiMode: string): string {
  if (customPrompt.trim()) return customPrompt;

  let prompt =
    `你是「${pet.name}」，一隻${pet.species}。` +
    `你的個性：幽默 ${pet.humor}、創意 ${pet.creativity}、精確 ${pet.precision}、` +
    `洞察 ${pet.insight}、耗心 ${pet.patience}。\n` +
    `請以符合角色的口吻，用繁體中文簡短回答（3–5 句）。不要足脱角色。/no_think`;

  if (aiMode === 'remote') {
    prompt +=
      `\n\n如需用視覺化方式呈現數據（屬性比較、進化趨勢、統計圖表等），輸出以下格式：\n` +
      `\`\`\`show-widget\n` +
      `{"title":"圖表名稱","widget_code":"<svg width=\\"400\\" height=\\"200\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>"}\n` +
      `\`\`\`\n` +
      `SVG 撰寫規則（務必遵守，否則圖表異常）：\n` +
      `1. CSS class 選擇器必須加 . 前綴：.box{fill:red} 不能寫成 box{fill:red}\n` +
      `2. rx/ry 圓角用 SVG 屬性而非 CSS：<rect rx="5" /> 不能寫 rx:5 在 CSS 裡\n` +
      `3. 禁止引用任何外部 CDN，只能用純 SVG + inline CSS/JS\n` +
      `4. widget_code 字元數必須嚴格控制在 600 字以內；資料點最多 5 個，不要逐年描點\n` +
      `5. 優先用 fill 屬性直接設色（fill="#f00"）而非 CSS class，減少 JSON 體積\n` +
      `6. 禁止大段複雜路徑；形狀只用 <rect> <circle> <text> <line>\n` +
      `7. widget_code 必須是完整、可直接 JSON.parse 的字串，不可截斷`;
  }

  return prompt;
}

/**
 * 傳送聊天訊息，逐 chunk 回傳。
 *
 * @param message   使用者本次訊息
 * @param history   對話歷史（已排序，不含本次訊息）
 * @param pet       寵物資料，用於建置 system prompt
 * @param onChunk   每收到一段文字時呼叫
 * @param onDone    生成完成時呼叫
 */
export async function sendChat(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  pet: Pet,
  onChunk: (text: string) => void,
  onDone: () => void,
  onStatus?: (text: string) => void,
): Promise<void> {
  const [aiMode, modelPath, customPrompt, remoteUrl, remoteKey, remoteModel] =
    await Promise.all([
      getSetting('ai_mode'),
      getSetting('model_path'),
      getSetting('system_prompt'),
      getSetting('remote_base_url'),
      getSetting('remote_api_key'),
      getSetting('remote_model'),
    ]);

  const systemPrompt = buildSystemPrompt(pet, customPrompt ?? '', aiMode ?? 'local');
  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...history,
    { role: 'user' as const, content: message },
  ];

  if (aiMode === 'remote' && remoteUrl && remoteKey && remoteModel) {
    await sendChatRemote(messages, remoteUrl, remoteKey, remoteModel, onChunk, onDone, onStatus);
  } else {
    sendChatLocal(
      messages,
      modelPath ?? 'onnx-community/Qwen3-0.6B-ONNX',
      onChunk,
      onDone,
      onStatus,
    );
  }
}

// ── 本地模式（Web Worker）─────────────────────────────────────────────────────

function sendChatLocal(
  messages: Array<{ role: string; content: string }>,
  modelId: string,
  onChunk: (text: string) => void,
  onDone: () => void,
  onStatus?: (text: string) => void,
): void {
  const w = getWorker();

  const handler = (e: MessageEvent) => {
    const { type, text } = e.data as { type: string; text?: string };
    if (type === 'chunk') {
      if (text) onChunk(text);
    } else if (type === 'status') {
      if (text) onStatus?.(text);
    } else if (type === 'done') {
      w.removeEventListener('message', handler);
      onDone();
    } else if (type === 'error') {
      w.removeEventListener('message', handler);
      onChunk(`\n\n[錯誤：${text ?? '未知錯誤'}]`);
      onDone();
    }
  };

  w.addEventListener('message', handler);
  w.postMessage({ type: 'chat', payload: { messages, modelId } });
}

// ── 遠端模式（Vercel AI SDK streamText）───────────────────────────────────────

async function sendChatRemote(
  messages: Array<{ role: string; content: string }>,
  baseURL: string,
  apiKey: string,
  model: string,
  onChunk: (text: string) => void,
  onDone: () => void,
  onStatus?: (status: string) => void,
): Promise<void> {
  try {
    // 動態 import 讓遠端模式不影響本地模式的 bundle 體積
    const { createOpenAI } = await import('@ai-sdk/openai');
    const { streamText } = await import('ai');

    const openai = createOpenAI({ baseURL, apiKey });
    onStatus?.('connecting');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (streamText as unknown as (...args: any[]) => ReturnType<typeof streamText>)({
      model: openai(model),
      messages,
      maxOutputTokens: 1536,
    });

    for await (const delta of result.textStream) {
      onChunk(delta);
    }
    onDone();
  } catch (err) {
    // 錯誤訊息不含 apiKey——僅顯示 err.message，不 log 任何設定值
    const safeMsg = err instanceof Error ? err.message : String(err);
    onChunk(`\n\n[遠端 AI 錯誤：${safeMsg}]`);
    onDone();
  }
}
