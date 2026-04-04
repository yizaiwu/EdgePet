import '@uiw/react-md-editor/markdown-editor.css';
import { useState } from 'react';

import JournalList   from './components/JournalList';
import JournalEditor from './components/JournalEditor';
import PetPanel      from './components/PetPanel';
import ChatWindow    from './components/ChatWindow';
import EggScreen     from './components/EggScreen';
import { usePet }    from './hooks/usePet';
import { useJournal } from './hooks/useJournal';
import type { Pet }  from './lib/types';

export default function App() {
  const { pet, loading, refetch } = usePet();
  const [fadeIn, setFadeIn] = useState(false);

  function handleHatched(_newPet: Pet) {
    refetch();
    setTimeout(() => setFadeIn(true), 50);
  }

  const {
    journals, selectedDate, content, saving, today,
    selectDate, setContent, handleDelete,
  } = useJournal(pet, refetch);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-950 text-gray-500">
        <div className="animate-pulse text-4xl">🥚</div>
      </div>
    );
  }

  if (!pet) {
    return <EggScreen onHatched={handleHatched} />;
  }

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-gray-950 text-white select-none transition-opacity duration-300 ${
        fadeIn ? 'opacity-100' : 'opacity-100'
      }`}
    >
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

      {/* 右欄：寵物 Panel + 聊天 */}
      <aside className="w-72 shrink-0 flex flex-col border-l border-gray-700 bg-gray-900 overflow-hidden">
        <PetPanel pet={pet} />
        <ChatWindow pet={pet} onPetUpdated={refetch} />
      </aside>
    </div>
  );
}
