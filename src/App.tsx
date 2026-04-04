import '@uiw/react-md-editor/markdown-editor.css';
import { useState } from 'react';

import TabBar, { type AppTab } from './components/TabBar';
import JournalList   from './components/JournalList';
import JournalEditor from './components/JournalEditor';
import PetPanel      from './components/PetPanel';
import ChatWindow    from './components/ChatWindow';
import EggScreen     from './components/EggScreen';
import TasksView     from './components/TasksView';
import { usePet }    from './hooks/usePet';
import { useJournal } from './hooks/useJournal';
import type { Pet }  from './lib/types';

export default function App() {
  const { pet, loading, refetch } = usePet();
  const [activeTab, setActiveTab] = useState<AppTab>('journal');

  function handleHatched(_newPet: Pet) { refetch(); }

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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-gray-950 text-white select-none">
      {/* 頂部 Tab bar */}
      <TabBar active={activeTab} onChange={setActiveTab} />

      {/* 主內容區 */}
      <div className="flex flex-1 overflow-hidden">

        {/* 左+中欄：依 Tab 切換 */}
        {activeTab === 'journal' && (
          <>
            <JournalList
              journals={journals}
              selectedDate={selectedDate}
              today={today}
              onSelect={selectDate}
              onDelete={handleDelete}
              onNewToday={() => selectDate(today)}
            />
            <JournalEditor
              date={selectedDate}
              content={content}
              saving={saving}
              onChange={setContent}
            />
          </>
        )}

        {activeTab === 'tasks' && (
          <TasksView onPetUpdated={refetch} />
        )}

        {activeTab === 'schedule' && (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
            排程功能（步驟 11）
          </div>
        )}

        {activeTab === 'whiteboard' && (
          <div className="flex-1 flex items-center justify-center flex-col gap-2 text-gray-500 text-sm">
            <span className="text-3xl">🖊</span>
            即將推出
          </div>
        )}

        {/* 右欄：永遠顯示 */}
        <aside className="w-72 shrink-0 flex flex-col border-l border-gray-700 bg-gray-900 overflow-hidden">
          <PetPanel pet={pet} />
          <ChatWindow pet={pet} onPetUpdated={refetch} />
        </aside>
      </div>
    </div>
  );
}
