/**
 * src/components/ChatWindow/index.tsx
 * 右欄下半部的 AI 聊天視窗。
 */

import { useRef, useEffect } from 'react';
import type { Pet } from '../../lib/types';
import { useChat } from '../../hooks/useChat';

interface Props {
  pet: Pet | null;
  onPetUpdated: () => void;
}

export default function ChatWindow({ pet, onPetUpdated }: Props) {
  const { messages, input, setInput, send, streaming, streamText, statusText } =
    useChat(pet, onPetUpdated);
  const bottomRef = useRef<HTMLDivElement>(null);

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
    <div className="h-64 shrink-0 flex flex-col border-t border-gray-700 bg-gray-900">
      {/* 訊息列表 */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 min-h-0">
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
            <div
              className={`max-w-[85%] rounded-lg px-3 py-1.5 text-xs leading-relaxed whitespace-pre-wrap select-text ${
                msg.role === 'user'
                  ? 'bg-purple-700 text-white'
                  : 'bg-gray-700 text-gray-200'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {/* 串流中顯示逐字輸出 */}
        {streaming && streamText && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-lg px-3 py-1.5 text-xs leading-relaxed bg-gray-700 text-gray-200 whitespace-pre-wrap select-text">
              {streamText}
              <span className="inline-block w-1 h-3 bg-gray-400 ml-0.5 animate-pulse" />
            </div>
          </div>
        )}

        {/* 等待第一個 token / 模型載入進度 */}
        {streaming && !streamText && (
          <div className="flex justify-start">
            <div className="bg-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-400">
              {statusText || `${pet?.name ?? 'AI'} 思考中`}
              <span className="animate-pulse">…</span>
            </div>
          </div>
        )}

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
