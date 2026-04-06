/**
 * src/components/ChatWindow/index.tsx
 * 右欄下半部的 AI 聊天視窗。
 */

import { useRef, useEffect, useState, type CSSProperties } from 'react';
import type { Pet } from '../../lib/types';
import { useChat } from '../../hooks/useChat';
import {
  parseMessage,
  hasOpenWidget,
  textBeforeOpenWidget,
} from './parseWidgets';
import WidgetRenderer from './WidgetRenderer';

/**
 * 解析訊息中的 <think>...</think> 推理區塊
 *   thinkBlocks — 已閉合的思考內容陣列
 *   remainder   — think 區塊之外的正式回應
 *   isThinking  — 串流中有未閉合的 <think>（即模型正在思考）
 */
function parseThinkContent(text: string): {
  thinkBlocks: string[];
  remainder: string;
  isThinking: boolean;
} {
  const thinkBlocks: string[] = [];
  let rest = text.replace(/<think>([\s\S]*?)<\/think>/g, (_, content: string) => {
    thinkBlocks.push(content.trim());
    return '';
  });
  const openIdx = rest.indexOf('<think>');
  const isThinking = openIdx >= 0;
  if (isThinking) rest = rest.slice(0, openIdx);
  return { thinkBlocks, remainder: rest.trim(), isThinking };
}

interface Props {
  pet: Pet | null;
  onPetUpdated: () => void;
}

export default function ChatWindow({ pet, onPetUpdated }: Props) {
  const { messages, input, setInput, send, streaming, streamText, statusText } =
    useChat(pet, onPetUpdated);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [fontSize, setFontSize] = useState(() => {
    const v = localStorage.getItem('ep_chatFontSize');
    return v ? parseInt(v, 10) : 12;
  });
  function changeFontSize(delta: number) {
    setFontSize(f => {
      const nf = Math.max(10, Math.min(20, f + delta));
      localStorage.setItem('ep_chatFontSize', String(nf));
      return nf;
    });
  }

  // 自動捲動到最新訊息
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamText]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  };

  return (
    <div className="h-full flex flex-col border-t border-gray-700 bg-gray-900">
      {/* 標題列 + 字體大小控制 */}
      <div className="flex items-center justify-between px-3 py-1 border-b border-gray-700 shrink-0">
        <span className="text-xs text-gray-400">💬 AI 對話</span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => changeFontSize(-1)}
            title="縮小字體"
            className="w-5 h-5 flex items-center justify-center rounded text-gray-500 hover:text-gray-200 hover:bg-gray-700 transition-colors"
            style={{ fontSize: '10px' }}
          >A⁻</button>
          <span className="w-6 text-center text-gray-500 select-none" style={{ fontSize: '10px' }}>{fontSize}</span>
          <button
            onClick={() => changeFontSize(1)}
            title="放大字體"
            className="w-5 h-5 flex items-center justify-center rounded text-gray-500 hover:text-gray-200 hover:bg-gray-700 transition-colors"
            style={{ fontSize: '10px' }}
          >A⁺</button>
        </div>
      </div>
      {/* 訊息列表 */}
      <div
        className="flex-1 overflow-y-auto px-3 py-2 space-y-2 min-h-0 chat-msgs"
        style={{ '--chat-fs': `${fontSize}px` } as CSSProperties}
      >
        {messages.length === 0 && !streaming && (
          <p className="text-center text-xs text-gray-500 pt-4">
            {pet ? `對 ${pet.name} 說點什麼吧…` : '先孵蛋才能聊天'}
          </p>
        )}

        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'user' ? (
              <div className="max-w-[85%] rounded-lg px-3 py-1.5 text-xs leading-relaxed whitespace-pre-wrap select-text bg-purple-700 text-white">
                {msg.content}
              </div>
            ) : (
              /* assistant：解析 show-widget 圍欄，分段渲染文字 + widget */
              <div className="w-full space-y-1">
                {parseMessage(msg.content).map((seg, i) =>
                  seg.type === 'text' ? (() => {
                    const { thinkBlocks, remainder } = parseThinkContent(seg.text);
                    if (!thinkBlocks.length && !remainder) return null;
                    return (
                      <div key={i} className="space-y-1">
                        {thinkBlocks.map((tb, ti) => (
                          <details key={ti} className="group">
                            <summary className="text-xs text-gray-500 cursor-pointer select-none list-none flex items-center gap-1 hover:text-gray-400 px-1">
                              <span className="inline-block transition-transform group-open:rotate-90">▶</span>
                              💭 思考過程
                            </summary>
                            <div className="mt-1 ml-3 px-3 py-1.5 rounded bg-gray-800 text-gray-500 italic whitespace-pre-wrap select-text text-xs leading-relaxed border-l-2 border-gray-600">
                              {tb}
                            </div>
                          </details>
                        ))}
                        {remainder && (
                          <div className="max-w-[95%] rounded-lg px-3 py-1.5 text-xs leading-relaxed bg-gray-700 text-gray-200 whitespace-pre-wrap select-text">
                            {remainder}
                          </div>
                        )}
                      </div>
                    );
                  })() : seg.type === 'widget-error' ? (
                    <div
                      key={i}
                      className="my-1 rounded-lg bg-gray-900 border border-red-800 px-3 py-2 text-xs text-red-400"
                    >
                      ⚠ 圖表生成失敗（SVG 輸出被截斷）。請重新詢問並要求「簡單版圖表」。
                    </div>
                  ) : (
                    <WidgetRenderer key={i} widgetCode={seg.code} />
                  ),
                )}
              </div>
            )}
          </div>
        ))}

        {/* 串流中顯示逐字輸出 */}
        {streaming && (streamText || statusText) && (() => {
          const { thinkBlocks, remainder, isThinking } = parseThinkContent(streamText ?? '');
          return (
            <div className="flex justify-start">
              <div className="w-full space-y-1">
                {hasOpenWidget(streamText) ? (
                  /* show-widget 圍欄已開啟但未閉合：顯示前段文字 + shimmer */
                  <>
                    {textBeforeOpenWidget(streamText).trim() && (
                      <div className="rounded-lg px-3 py-1.5 text-xs leading-relaxed bg-gray-700 text-gray-200 whitespace-pre-wrap select-text">
                        {textBeforeOpenWidget(streamText).trim()}
                      </div>
                    )}
                    <div className="my-1 rounded-lg bg-gray-700 border border-gray-600 animate-pulse flex items-center px-3 text-xs text-gray-500" style={{ height: '80px' }}>
                      正在生成視覺化圖表…
                    </div>
                  </>
                ) : isThinking ? (
                  /* 模型正在思考（<think> 已開啟但未閉合） */
                  <div className="bg-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-400">
                    💭 {pet?.name ?? 'AI'} 思考中
                    <span className="animate-pulse">…</span>
                  </div>
                ) : remainder ? (
                  /* 思考完成，正在輸出回應 */
                  <>
                    {thinkBlocks.length > 0 && (
                      <div className="text-xs text-gray-500 px-1">💭 思考完成</div>
                    )}
                    <div className="rounded-lg px-3 py-1.5 text-xs leading-relaxed bg-gray-700 text-gray-200 whitespace-pre-wrap select-text">
                      {remainder}
                      <span className="inline-block w-1 h-3 bg-gray-400 ml-0.5 animate-pulse" />
                    </div>
                  </>
                ) : (
                  /* 等待第一個 token / 模型載入進度 */
                  <div className="bg-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-400">
                    {statusText || `${pet?.name ?? 'AI'} 思考中`}
                    <span className="animate-pulse">…</span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <div ref={bottomRef} />
      </div>

      {/* 輸入框 */}
      <div className="px-2 pb-2 shrink-0">
        <div className="flex gap-1.5 items-end">
          <textarea
            rows={1}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={streaming || !pet}
            placeholder={pet ? '輸入訊息，Enter 傳送…' : '先孵蛋才能聊天'}
            className="flex-1 bg-gray-800 rounded px-2 py-1.5 text-xs text-white resize-none outline-none focus:ring-1 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            onClick={() => void send(input)}
            disabled={streaming || !pet || !input.trim()}
            className="shrink-0 px-2 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 rounded text-xs transition-colors"
          >
            發送
          </button>
        </div>
      </div>
    </div>
  );
}
