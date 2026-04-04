import '@uiw/react-md-editor/markdown-editor.css';

import JournalList   from './components/JournalList';
import JournalEditor from './components/JournalEditor';
import PetPanel      from './components/PetPanel';
import { usePet }    from './hooks/usePet';
import { useJournal } from './hooks/useJournal';

export default function App() {
  const { pet, refetch } = usePet();

  const {
    journals, selectedDate, content, saving, today,
    selectDate, setContent, handleDelete,
  } = useJournal(pet, refetch);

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

      {/* 右欄：寵物 Panel + 聊天（步驟 6 填入） */}
      <aside className="w-72 shrink-0 flex flex-col border-l border-gray-700 bg-gray-900 overflow-hidden">
        <PetPanel pet={pet} />
        <div className="h-64 shrink-0 border-t border-gray-700 flex items-center justify-center text-gray-600 text-sm">
          AI 聊天（步驟 6）
        </div>
      </aside>
    </div>
  );
}
