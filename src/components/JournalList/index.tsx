import type { JournalEntry } from '../../lib/types';

interface Props {
  journals: JournalEntry[];
  selectedDate: string;
  today: string;
  onSelect: (date: string) => void;
  onDelete: (id: number, date: string) => void;
  onNewToday: () => void;
}

export default function JournalList({
  journals, selectedDate, today, onSelect, onDelete, onNewToday,
}: Props) {
  const hasToday = journals.some(j => j.date === today);

  return (
    <aside className="w-44 shrink-0 flex flex-col bg-gray-900 border-r border-gray-700 h-full">
      {/* 標題列 */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-gray-700">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">日誌</span>
        {!hasToday && (
          <button
            onClick={onNewToday}
            title="新增今日日誌"
            className="text-purple-400 hover:text-purple-300 text-lg leading-none"
          >
            +
          </button>
        )}
      </div>

      {/* 日期清單 */}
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
            <span className="truncate">{formatDate(j.date)}</span>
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
    </aside>
  );
}

function formatDate(dateStr: string): string {
  // YYYY-MM-DD → MM/DD（當年）或 YY/MM/DD（跨年）
  const [y, m, d] = dateStr.split('-');
  const thisYear = new Date().getFullYear().toString();
  return y === thisYear ? `${m}/${d}` : `${y.slice(2)}/${m}/${d}`;
}
