import '@uiw/react-md-editor/markdown-editor.css';
import React, { useState, useEffect } from 'react';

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

// 可調整欄寬 / 面板高度（localStorage 持久化）
function loadInt(key: string, def: number) {
  const v = localStorage.getItem(key);
  return v ? parseInt(v, 10) : def;
}

export default function App() {
  const { pet, loading, refetch, setPet: setPetState } = usePet();
  const [activeTab, setActiveTab] = useState<AppTab>('journal');
  const [leftTab,   setLeftTab]   = useState<LeftTab>('journal');

  // 欄位寬度 / 聊天視窗高度
  const [leftColW,   setLeftColWRaw]   = useState(() => loadInt('ep_leftColW',   176));
  const [rightColW,  setRightColWRaw]  = useState(() => loadInt('ep_rightColW',  288));
  const [chatPanelH, setChatPanelHRaw] = useState(() => loadInt('ep_chatPanelH', 260));

  function setLeftColW(v: number)   { setLeftColWRaw(v);   localStorage.setItem('ep_leftColW',   String(v)); }
  function setRightColW(v: number)  { setRightColWRaw(v);  localStorage.setItem('ep_rightColW',  String(v)); }
  function setChatPanelH(v: number) { setChatPanelHRaw(v); localStorage.setItem('ep_chatPanelH', String(v)); }

  // 主題：'dark' | 'light'
  const [theme, setTheme] = useState<'dark' | 'light'>(
    () => (localStorage.getItem('ep_theme') as 'dark' | 'light') ?? 'dark'
  );
  function toggleTheme() {
    const t = theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    localStorage.setItem('ep_theme', t);
  }

  /** 水平拖曳（dir=1：向右增大；dir=-1：向右縮小） */
  function startHDrag(e: React.MouseEvent, cur: number, setter: (v: number) => void, min: number, max: number, dir: 1 | -1 = 1) {
    e.preventDefault();
    const x0 = e.clientX;
    const onMove = (ev: MouseEvent) => setter(Math.max(min, Math.min(max, cur + (ev.clientX - x0) * dir)));
    const onUp = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /** 垂直拖曳（往上拖增大下方面板） */
  function startVDrag(e: React.MouseEvent, cur: number, setter: (v: number) => void, min: number, max: number) {
    e.preventDefault();
    const y0 = e.clientY;
    const onMove = (ev: MouseEvent) => setter(Math.max(min, Math.min(max, cur - (ev.clientY - y0))));
    const onUp = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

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
    <div data-theme={theme} className="flex flex-col h-screen w-screen overflow-hidden bg-gray-950 text-white select-none">
      {/* 頂部 Tab bar */}
      <TabBar active={activeTab} onChange={setActiveTab} theme={theme} onThemeToggle={toggleTheme} />

      {/* 主內容區 */}
      <div className="flex flex-1 overflow-hidden">

        {/* 左+中欄：依 Tab 切換 */}
        {activeTab === 'journal' && (
          <>
            {/* 左欄：JournalList（寬度可拖曳） */}
            <div style={{ width: leftColW }} className="shrink-0 overflow-hidden">
              <JournalList
                leftTab={leftTab}
                onLeftTabChange={setLeftTab}
                journals={journals}
                selectedDate={selectedDate}
                today={today}
                onSelect={date => { selectDate(date); }}
                onDelete={handleDelete}
              />
            </div>

            {leftTab === 'journal' && (
              <>
                {/* 左欄拖曳把手 */}
                <div
                  className="w-1 shrink-0 bg-gray-700 hover:bg-purple-600 active:bg-purple-500 cursor-col-resize transition-colors"
                  onMouseDown={e => startHDrag(e, leftColW, setLeftColW, 120, 400)}
                />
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
                  theme={theme}
                />
              </>
            )}

            {leftTab === 'notes' && (
              <>
                {/* 筆記列拖曳把手（左欄末） */}
                <div
                  className="w-1 shrink-0 bg-gray-700 hover:bg-purple-600 active:bg-purple-500 cursor-col-resize transition-colors"
                  onMouseDown={e => startHDrag(e, leftColW, setLeftColW, 120, 400)}
                />
                {/* NotesList（與左欄共用 leftColW） */}
                <div style={{ width: leftColW }} className="shrink-0 overflow-hidden">
                  <NotesList
                    notes={notes}
                    selectedNoteId={selectedNote?.id ?? null}
                    onSelect={selectNote}
                    onAdd={addNote}
                    onDelete={removeNote}
                  />
                </div>
                {/* NotesList 拖曳把手 */}
                <div
                  className="w-1 shrink-0 bg-gray-700 hover:bg-purple-600 active:bg-purple-500 cursor-col-resize transition-colors"
                  onMouseDown={e => startHDrag(e, leftColW, setLeftColW, 120, 400)}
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
                    theme={theme}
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

        {/* 右欄寬度拖曳把手 */}
        <div
          className="w-1 shrink-0 bg-gray-700 hover:bg-purple-600 active:bg-purple-500 cursor-col-resize transition-colors"
          onMouseDown={e => startHDrag(e, rightColW, setRightColW, 220, 800, -1)}
        />

        {/* 右欄：永遠顯示 */}
        <aside style={{ width: rightColW }} className="shrink-0 flex flex-col bg-gray-900 overflow-hidden">
          <PetPanel pet={pet} cronTaskCount={cronTasks.filter(t => t.is_enabled).length} />
          {/* 上下分割拖曳把手 */}
          <div
            className="h-1 shrink-0 bg-gray-700 hover:bg-purple-600 active:bg-purple-500 cursor-row-resize transition-colors"
            onMouseDown={e => startVDrag(e, chatPanelH, setChatPanelH, 150, 600)}
          />
          <div style={{ height: chatPanelH }} className="shrink-0 overflow-hidden flex flex-col">
            <ChatWindow pet={pet} onPetUpdated={refetch} />
          </div>
          <p className="text-center text-gray-700 text-xs py-1 shrink-0">Made with ❤️ by 乙仔</p>
        </aside>
      </div>
    </div>
  );
}
