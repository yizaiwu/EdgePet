import { useState, useRef } from 'react';
import MDEditor, { commands } from '@uiw/react-md-editor';
import BacklinksPanel from '../BacklinksPanel';
import type { NoteSummary, JournalEntry } from '../../lib/types';

interface Props {
  date: string;
  journalId: number;
  content: string;
  saving: boolean;
  onChange: (val: string) => void;
  allNotes: NoteSummary[];
  journals: JournalEntry[];
  onJumpToNote: (id: number) => void;
  onJumpToJournal: (date: string) => void;
  theme?: 'dark' | 'light';
}

export default function JournalEditor({
  date, journalId, content, saving, onChange,
  allNotes, journals, onJumpToNote, onJumpToJournal,
  theme = 'dark',
}: Props) {
  const [overlay, setOverlay] = useState<string[] | null>(null);
  const contentRef = useRef(content);
  contentRef.current = content;

  function handleChange(val: string) {
    onChange(val);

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
    const cur = contentRef.current;
    const before = cur.slice(0, cursor);
    const after  = cur.slice(cursor);
    const openIdx = before.lastIndexOf('[[');
    const newContent = before.slice(0, openIdx) + `[[${ref}]]` + after;
    onChange(newContent);
    setOverlay(null);
  }

  return (
    <div className="flex flex-col flex-1 min-w-0 h-full bg-gray-950 relative">
      {/* 頂部工具列 */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-700 shrink-0">
        <span className="text-sm text-gray-300 font-medium">{date}</span>
        <span className="text-xs text-gray-500">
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
          onChange={val => handleChange(val ?? '')}
          height="100%"
          preview="live"
          hideToolbar={false}
          extraCommands={[commands.codeEdit, commands.codeLive, commands.codePreview]}
          style={{ height: '100%', background: 'transparent' }}
          textareaProps={{ placeholder: '開始撰寫今天的日誌…（支援 [[雙向連結]]）' }}
        />
      </div>

      {/* 反向連結面板 */}
      {journalId > 0 && (
        <BacklinksPanel
          targetType="journal"
          targetId={journalId}
          onJumpToJournal={onJumpToJournal}
          onJumpToNote={onJumpToNote}
        />
      )}
    </div>
  );
}
