/**
 * src/workers/ai.worker.ts
 * AI 推理 Web Worker——在獨立執行緒執行 Transformers.js ONNX 推理，避免凍結 UI。
 *
 * 訊息協定（Worker → 主執行緒）：
 *   { type: 'status', text: string }  — 模型載入進度
 *   { type: 'ready' }                 — 模型就緒
 *   { type: 'chunk', text: string }   — 串流 token
 *   { type: 'done' }                  — 生成完成
 *   { type: 'error', text: string }   — 錯誤
 *
 * 訊息協定（主執行緒 → Worker）：
 *   { type: 'init',  payload: { modelId } }
 *   { type: 'chat',  payload: { messages, modelId } }
 */

import { pipeline, TextStreamer } from '@huggingface/transformers';
import type { TextGenerationPipeline } from '@huggingface/transformers';

let generatorPipeline: TextGenerationPipeline | null = null;
let currentModelId = '';

async function initPipeline(modelId: string): Promise<void> {
  if (currentModelId === modelId && generatorPipeline) return;

  self.postMessage({ type: 'status', text: '模型載入中…' });

  generatorPipeline = await pipeline('text-generation', modelId, {
    device: 'wasm',  // Tauri Edge WebView2 不保證 WebGPU，用 wasm 最相容
    dtype: 'q4',
    progress_callback: (p: { status: string; progress?: number; file?: string }) => {
      if (p.status === 'downloading' && p.progress !== undefined) {
        self.postMessage({ type: 'status', text: `下載 ${p.file ?? '模型'} ${Math.round(p.progress)}%` });
      } else if (p.status === 'loading') {
        self.postMessage({ type: 'status', text: '模型載入中…' });
      }
    },
  }) as TextGenerationPipeline;

  currentModelId = modelId;
  self.postMessage({ type: 'ready' });
}

self.onmessage = async (e: MessageEvent) => {
  const { type, payload } = e.data as {
    type: 'init' | 'chat';
    payload: { modelId: string; messages?: Array<{ role: string; content: string }> };
  };

  if (type === 'init') {
    try {
      await initPipeline(payload.modelId);
    } catch (err) {
      self.postMessage({ type: 'error', text: String(err) });
    }
    return;
  }

  if (type === 'chat') {
    const { messages, modelId } = payload as {
      modelId: string;
      messages: Array<{ role: string; content: string }>;
    };

    try {
      await initPipeline(modelId);

      if (!generatorPipeline) {
        self.postMessage({ type: 'error', text: '模型未就緒' });
        return;
      }

      const streamer = new TextStreamer(
        (generatorPipeline as unknown as { tokenizer: ConstructorParameters<typeof TextStreamer>[0] }).tokenizer,
        {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: (text: string) => {
            // 過濾 <think>...</think> 推理區塊（Qwen3 可能輸出）
            const filtered = text.replace(/<think>[\s\S]*?<\/think>/g, '');
            if (filtered) {
              self.postMessage({ type: 'chunk', text: filtered });
            }
          },
        },
      );

      await generatorPipeline(
        messages as unknown as Parameters<typeof generatorPipeline>[0],
        {
          max_new_tokens: 512,
          do_sample: false,
          streamer,
        } as Parameters<typeof generatorPipeline>[1],
      );

      self.postMessage({ type: 'done' });
    } catch (err) {
      self.postMessage({ type: 'error', text: String(err) });
      self.postMessage({ type: 'done' });
    }
  }
};
