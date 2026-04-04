import { useRef } from 'react';
import type { JournalEntry } from '../../lib/types';

export type LeftTab = 'journal' | 'notes';

interface Props {
  leftTab: LeftTab;
  onLeftTabChange: (tab: LeftTab) => void;
  journals: JournalEntry[];
  selectedDate: string;
  today: string;
  onSelect: (date: string) => void;
  onDelete: (id: number, date: string) => void;
}

export default function JournalList({
  leftTab, onLeftTabChange,
  journals, selectedDate, today, onSelect, onDelete,
}: Props) {
  const dateInputRef = useRef<HTMLInputElement>(null);

  function handleNewJournal() {
    if (dateInputRef.current) {
      dateInputRef.current.value = today;
      dateInputRef.current.showPicker?.();
    }
  }

  return (
    <aside className="w-44 shrink-0 flex flex-col bg-gray-900 border-r border-gray-700 h-full">
      {/* Sub-Tab bar */}
      <div className="flex border-b border-gray-700">
        <button
          onClick={() => onLeftTabChange('journal')}
          className={`flex-1 py-2 text-xs font-medium transition-colors ${
            leftTab === 'journal'
              ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          日誌
        </button>
        <button
          onClick={() => onLeftTabChange('notes')}
          className={`flex-1 py-2 text-xs font-medium transition-colors ${
            leftTab === 'notes'
              ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          筆記
        </button>
      </div>

      {/* 日誌 Tab 內容 */}
      {leftTab === 'journal' && (
        <>
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">日誌</span>
            <button
              onClick={handleNewJournal}
              title="新增日誌"
              className="text-purple-400 hover:text-purple-300 text-lg leading-none"
            >
              +
            </button>
            <input
              ref={dateInputRef}
              type="date"
              className="absolute w-0 h-0 opacity-0 pointer-events-none"
              onChange={e => { if (e.target.value) onSelect(e.target.value); }}
            />
          </div>
          <ul className="flex-1 overflow-y-auto py-1">
            {journals.length === 0 && (
              <li className="px-3 py-4 text-center text-xs text-gray-500">尚無日誌</li>
            )}
            {journals.map(j => (
              <li
                key={j.id}
                className={`group flex items-center justify-between px-3 py-2 cursor-pointer text-sm hover:bg-gray-800 transition-colors ${
                  j.date === selectedDate ? 'bg-gray-800 text-purple-400' : 'text-gray-300'
                }`}
                onClick={() => onSelect(j.date)}
              >
                <span className="truncate text-xs">{formatDate(j.date)}</span>
                <button
                  onClick={e => { e.stopPropagation(); onDelete(j.id, j.date); }}
                  title="刪除"
                  className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 text-xs ml-1 transition-opacity"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* 筆記 Tab — 空狀態（父層決定渲染 NotesList）*/}
      {leftTab === 'notes' && (
        <div className="flex-1" />
      )}
    </aside>
  );
}

function formatDate(date: string) {
  const d = new Date(date + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}（${['日','一','二','三','四','五','六'][d.getDay()]}）`;
}
