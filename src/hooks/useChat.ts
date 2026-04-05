/**
 * src/hooks/useChat.ts
 * 管理聊天訊息狀態、歷史載入、傳送訊息與 pet.chat_count 更新。
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { getChatMessages, addChatMessage, getSetting, updatePet } from '../lib/db';
import { sendChat } from '../lib/ai';
import { calcEvoProgress } from '../lib/evolution';
import type { ChatMessage, Pet } from '../lib/types';

export function useChat(pet: Pet | null, onPetUpdated?: () => void) {
  const [messages, setMessages]     = useState<ChatMessage[]>([]);
  const [input, setInput]           = useState('');
  const [streaming, setStreaming]   = useState(false);
  const [streamText, setStreamText] = useState('');
  const [statusText, setStatusText] = useState('');

  // 用 ref 確保 callback closure 取到最新 pet
  const petRef = useRef<Pet | null>(null);
  petRef.current = pet;

  // 初始載入對話歷史
  useEffect(() => {
    getChatMessages().then(setMessages);
  }, []);

  const send = useCallback(async (text: string) => {
    if (!text.trim() || streaming || !petRef.current) return;
    const currentPet = petRef.current;

    // 儲存使用者訊息
    const userMsg = await addChatMessage('user', text);
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setStreaming(true);
    setStreamText('');
    setStatusText('');

    // 取對話歷史（最後 N 筆）
    const limitStr = await getSetting('chat_history_limit');
    const limit = parseInt(limitStr ?? '20', 10);
    const allMsgs = await getChatMessages();
    const history = allMsgs
      .slice(-(limit))
      .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    let fullResponse = '';

    await sendChat(
      text,
      history,
      currentPet,
      (chunk) => {
        fullResponse += chunk;
        setStreamText(fullResponse);
      },
      async () => {
        setStreaming(false);
        setStreamText('');
        setStatusText('');

        if (!fullResponse.trim()) return;

        // 過濾 <think>...</think> 推理區塊（Qwen3 streaming 時標籤跨多個 chunk，單一 chunk regex 無法匹配）
        const cleanResponse = fullResponse.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (!cleanResponse) return;

        // 儲存 AI 回應
        const aiMsg = await addChatMessage('assistant', cleanResponse);
        setMessages(prev => [...prev, aiMsg]);

        // chat_count +1，重算 evo_progress
        const newChatCount = currentPet.chat_count + 1;
        const petWithNewCount = { ...currentPet, chat_count: newChatCount };
        const newEvo = calcEvoProgress(petWithNewCount);
        await updatePet({ chat_count: newChatCount, evo_progress: newEvo });
        onPetUpdated?.();
      },
      (status) => setStatusText(status),
    );
  }, [streaming, onPetUpdated]);

  return { messages, input, setInput, send, streaming, streamText, statusText };
}
