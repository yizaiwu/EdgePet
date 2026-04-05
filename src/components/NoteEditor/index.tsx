import { useState, useEffect, useRef } from 'react';
import MDEditor, { commands } from '@uiw/react-md-editor';
import type { NoteDetail, NoteSummary, JournalEntry } from '../../lib/types';
import BacklinksPanel from '../BacklinksPanel';

interface Props {
  note: NoteDetail;
  allNotes: NoteSummary[];
  journals: JournalEntry[];
  saving: boolean;
  onTitleChange: (id: number, title: string) => void;
  onContentChange: (id: number, title: string, content: string) => void;
  onJumpToJournal: (date: string) => void;
  onJumpToNote: (id: number) => void;
  theme?: 'dark' | 'light';
}

export default function NoteEditor({
  note, allNotes, journals, saving,
  onTitleChange, onContentChange, onJumpToJournal, onJumpToNote,
  theme = 'dark',
}: Props) {
  const [title,   setTitle]   = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [overlay, setOverlay] = useState<string[] | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleRef = useRef(title);
  titleRef.current = title;

  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    setOverlay(null);
  }, [note.id]);

  function debounceContentSave(newContent: string) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      onContentChange(note.id, titleRef.current, newContent);
    }, 1000);
  }

  function handleContentChange(val: string) {
    setContent(val);
    debounceContentSave(val);

    const textarea = document.querySelector('.w-md-editor-text-input') as HTMLTextAreaElement | null;
    if (!textarea) return;
    const cursor = textarea.selectionStart ?? val.length;
    const before = val.slice(0, cursor);
    const match = before.match(/\[\[([^\]]*?)$/);
    if (match) {
      const q = match[1];
      const noteMatches = allNotes
        .filter(n => n.title.toLowerCase().includes(q.toLowerCase()))
        .map(n => n.title);
      const journalMatches = journals
        .filter(j => j.date.includes(q))
        .map(j => j.date);
      setOverlay([...noteMatches, ...journalMatches].slice(0, 8));
    } else {
      setOverlay(null);
    }
  }

  function insertLink(ref: string) {
    const textarea = document.querySelector('.w-md-editor-text-input') as HTMLTextAreaElement | null;
    if (!textarea) { setOverlay(null); return; }
    const cursor = textarea.selectionStart;
    const before = content.slice(0, cursor);
    const after  = content.slice(cursor);
    const openIdx = before.lastIndexOf('[[');
    const newContent = before.slice(0, openIdx) + `[[${ref}]]` + after;
    setContent(newContent);
    setOverlay(null);
    debounceContentSave(newContent);
  }

  function handleTitleBlur() {
    if (title.trim() && title !== note.title) {
      onTitleChange(note.id, title.trim());
    }
  }

  return (
    <div data-testid="note-editor" className="flex flex-col flex-1 min-w-0 h-full bg-gray-950 relative">
      {/* 標題列 */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-700 shrink-0">
        <input
          className="flex-1 bg-transparent text-white font-medium outline-none placeholder-gray-600 text-sm"
          value={title}
          onChange={e => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          placeholder="筆記標題"
        />
        <span className="text-xs text-gray-500 shrink-0">
          {saving ? '儲存中…' : '已自動儲存'}
        </span>
      </div>

      {/* autocomplete overlay */}
      {overlay && overlay.length > 0 && (
        <div className="absolute top-12 left-4 z-50 bg-gray-800 border border-gray-600 rounded shadow-xl w-64 max-h-48 overflow-y-auto">
          {overlay.map(ref => (
            <button
              key={ref}
              onMouseDown={e => { e.preventDefault(); insertLink(ref); }}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-700 text-gray-200 border-b border-gray-700 last:border-0"
            >
              {ref.match(/^\d{4}-\d{2}-\d{2}$/) ? `📅 ${ref}` : `📄 ${ref}`}
            </button>
          ))}
        </div>
      )}

      {/* 編輯器 */}
      <div className="flex-1 overflow-hidden" data-color-mode={theme}>
        <MDEditor
          value={content}
          onChange={val => handleContentChange(val ?? '')}
          height="100%"
          preview="live"
          hideToolbar={false}
          extraCommands={[commands.codeEdit, commands.codeLive, commands.codePreview]}
          style={{ height: '100%', background: 'transparent' }}
          textareaProps={{ placeholder: '開始撰寫筆記…（支援 [[雙向連結]] 與 #標籤）' }}
        />
      </div>

      {/* 反向連結面板 */}
      <BacklinksPanel
        targetType="note"
        targetId={note.id}
        onJumpToJournal={onJumpToJournal}
        onJumpToNote={onJumpToNote}
      />
    </div>
  );
}
