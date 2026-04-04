import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import '@uiw/react-md-editor/markdown-editor.css';

import JournalList   from './components/JournalList';
import JournalEditor from './components/JournalEditor';
import { getPet }    from './lib/db';
import { useJournal } from './hooks/useJournal';
import type { Pet }  from './lib/types';

export default function App() {
  const [pet, setPet] = useState<Pet | null>(null);

  const fetchPet = async () => {
    const p = await getPet();
    setPet(p);
  };

  useEffect(() => {
    fetchPet();
    // 訂閱 Rust 端 emit("pet:updated") 事件
    const unlisten = listen('pet:updated', () => { fetchPet(); });
    return () => { unlisten.then(fn => fn()); };
  }, []);

  const {
    journals, selectedDate, content, saving, today,
    selectDate, setContent, handleDelete,
  } = useJournal(pet, fetchPet);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-950 text-white select-none">
      {/* 左欄：日誌日期列表 */}
      <JournalList
        journals={journals}
        selectedDate={selectedDate}
        today={today}
        onSelect={selectDate}
        onDelete={handleDelete}
        onNewToday={() => selectDate(today)}
      />

      {/* 中欄：Markdown 編輯器 */}
      <JournalEditor
        date={selectedDate}
        content={content}
        saving={saving}
        onChange={setContent}
      />

      {/* 右欄：寵物 Panel + 聊天（步驟 5/6 填入） */}
      <aside className="w-72 shrink-0 flex flex-col border-l border-gray-700 bg-gray-900">
        <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">
          寵物面板（步驟 5）
        </div>
        <div className="h-64 border-t border-gray-700 flex items-center justify-center text-gray-600 text-sm">
          AI 聊天（步驟 6）
        </div>
      </aside>
    </div>
  );
}
