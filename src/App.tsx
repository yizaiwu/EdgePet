import '@uiw/react-md-editor/markdown-editor.css';
import { useState, useEffect } from 'react';

import TabBar, { type AppTab } from './components/TabBar';
import JournalList   from './components/JournalList';
import type { LeftTab } from './components/JournalList';
import JournalEditor from './components/JournalEditor';
import NotesList     from './components/NotesList';
import NoteEditor    from './components/NoteEditor';
import PetPanel      from './components/PetPanel';
import ChatWindow    from './components/ChatWindow';
import EggScreen     from './components/EggScreen';
import TasksView     from './components/TasksView';
import ScheduleView  from './components/ScheduleView';
import CrmView       from './components/CrmView';
import { usePet }    from './hooks/usePet';
import { useJournal } from './hooks/useJournal';
import { useNotes }  from './hooks/useNotes';
import { useCronRunner } from './hooks/useCronRunner';
import type { Pet, CronTask }  from './lib/types';
import { getCronTasks } from './lib/db';

export default function App() {
  const { pet, loading, refetch, setPet: setPetState } = usePet();
  const [activeTab, setActiveTab] = useState<AppTab>('journal');
  const [leftTab,   setLeftTab]   = useState<LeftTab>('journal');

  // 直接用 hatchPet 返回的 pet 更新 state，避免 refetch 時序問題導致重複孵蛋
  function handleHatched(newPet: Pet) { setPetState(newPet); }

  const {
    journals, selectedDate, content, saving, today,
    selectDate, setContent, handleDelete,
  } = useJournal(pet, refetch);

  const {
    notes, selectedNote, noteSaving,
    loadNotes, selectNote, addNote, updateNote, removeNote,
  } = useNotes();

  const [cronTasks, setCronTasks] = useState<CronTask[]>([]);
  useEffect(() => { getCronTasks().then(setCronTasks); }, []);
  useCronRunner(cronTasks);

  useEffect(() => { loadNotes(); }, [loadNotes]);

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
              leftTab={leftTab}
              onLeftTabChange={setLeftTab}
              journals={journals}
              selectedDate={selectedDate}
              today={today}
              onSelect={date => { selectDate(date); }}
              onDelete={handleDelete}
            />
            {leftTab === 'journal' && (
              <JournalEditor
                date={selectedDate}
                journalId={journals.find(j => j.date === selectedDate)?.id ?? 0}
                content={content}
                saving={saving}
                onChange={setContent}
                allNotes={notes}
                journals={journals}
                onJumpToNote={async (noteId) => {
                  const { getNote } = await import('./lib/db');
                  const detail = await getNote(noteId);
                  if (detail) { setLeftTab('notes'); selectNote(detail); }
                }}
                onJumpToJournal={date => { selectDate(date); }}
              />
            )}
            {leftTab === 'notes' && (
              <>
                <NotesList
                  notes={notes}
                  selectedNoteId={selectedNote?.id ?? null}
                  onSelect={selectNote}
                  onAdd={addNote}
                  onDelete={removeNote}
                />
                {selectedNote ? (
                  <NoteEditor
                    note={selectedNote}
                    allNotes={notes}
                    journals={journals}
                    saving={noteSaving}
                    onTitleChange={(id, title) => updateNote(id, title, selectedNote.content)}
                    onContentChange={(id, title, noteContent) => updateNote(id, title, noteContent)}
                    onJumpToJournal={date => { setLeftTab('journal'); selectDate(date); }}
                    onJumpToNote={async (noteId) => {
                      const { getNote } = await import('./lib/db');
                      const detail = await getNote(noteId);
                      if (detail) selectNote(detail);
                    }}
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">
                    選擇或新增筆記
                  </div>
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'tasks' && (
          <TasksView onPetUpdated={refetch} />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView onTasksChanged={() => getCronTasks().then(setCronTasks)} />
        )}

        {activeTab === 'crm' && (
          <CrmView onTodoAdded={refetch} />
        )}

        {/* 右欄：永遠顯示 */}
        <aside className="w-72 shrink-0 flex flex-col border-l border-gray-700 bg-gray-900 overflow-hidden">
          <PetPanel pet={pet} cronTaskCount={cronTasks.filter(t => t.is_enabled).length} />
          <ChatWindow pet={pet} onPetUpdated={refetch} />
          <p className="text-center text-gray-700 text-xs py-1 shrink-0">Made with ❤️ by 乙仔</p>
        </aside>
      </div>
    </div>
  );
}
