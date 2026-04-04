import { useState } from 'react';
import type { NoteSummary, NoteDetail } from '../../lib/types';
import { getNote } from '../../lib/db';

interface Props {
  notes: NoteSummary[];
  selectedNoteId: number | null;
  onSelect: (note: NoteDetail) => void;
  onAdd: (title: string) => Promise<NoteDetail | null>;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
}

function parseTags(tagsJson: string): string[] {
  try { return JSON.parse(tagsJson); } catch { return []; }
}

export default function NotesList({ notes, selectedNoteId, onSelect, onAdd }: Props) {
  const [search, setSearch]     = useState('');
  const [adding, setAdding]     = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [error, setError]       = useState('');

  const filtered = search
    ? notes.filter(n => n.title.toLowerCase().includes(search.toLowerCase()))
    : notes;

  const titleConflict = newTitle.trim() !== '' && notes.some(n => n.title === newTitle.trim());

  async function handleAdd() {
    const t = newTitle.trim();
    if (!t || titleConflict) return;
    const note = await onAdd(t);
    if (!note) { setError('建立失敗，標題可能重複'); return; }
    setNewTitle('');
    setAdding(false);
    setError('');
  }

  async function handleSelect(n: NoteSummary) {
    const detail = await getNote(n.id);
    if (detail) onSelect(detail);
  }

  return (
    <aside className="w-44 shrink-0 flex flex-col bg-gray-900 border-r border-gray-700 h-full">
      {/* 搜尋列 */}
      <div className="px-2 py-2 border-b border-gray-700">
        <input
          className="w-full bg-gray-800 rounded px-2 py-1 text-xs text-white outline-none placeholder-gray-500"
          placeholder="搜尋標題…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* 新增表單 */}
      {adding ? (
        <div className="px-2 py-2 border-b border-gray-700 space-y-1">
          <input
            className={`w-full bg-gray-800 rounded px-2 py-1 text-xs text-white outline-none ${
              titleConflict ? 'ring-1 ring-red-500' : ''
            }`}
            placeholder="筆記標題"
            value={newTitle}
            onChange={e => { setNewTitle(e.target.value); setError(''); }}
            onKeyDown={e => {
              if (e.key === 'Enter') handleAdd();
              if (e.key === 'Escape') { setAdding(false); setNewTitle(''); }
            }}
            autoFocus
          />
          {(titleConflict || error) && (
            <div className="text-xs text-red-400">{error || '標題已存在'}</div>
          )}
          <div className="flex gap-1">
            <button
              onClick={handleAdd}
              disabled={titleConflict || !newTitle.trim()}
              className="flex-1 py-0.5 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 rounded text-xs"
            >確認</button>
            <button
              onClick={() => { setAdding(false); setNewTitle(''); setError(''); }}
              className="px-2 py-0.5 bg-gray-700 hover:bg-gray-600 rounded text-xs text-gray-400"
            >取消</button>
          </div>
        </div>
      ) : (
        <div className="px-2 py-1.5 border-b border-gray-700">
          <button
            onClick={() => setAdding(true)}
            className="w-full text-left text-xs text-purple-400 hover:text-purple-300"
          >+ 新增筆記</button>
        </div>
      )}

      {/* 筆記列表 */}
      <ul className="flex-1 overflow-y-auto py-1">
        {filtered.length === 0 && (
          <li className="px-3 py-4 text-center text-xs text-gray-500">
            {search ? '無匹配筆記' : '尚無筆記'}
          </li>
        )}
        {filtered.map(n => {
          const tags = parseTags(n.tags);
          return (
            <li
              key={n.id}
              onClick={() => handleSelect(n)}
              className={`px-2 py-2 cursor-pointer hover:bg-gray-800 transition-colors border-b border-gray-800 last:border-0 ${
                selectedNoteId === n.id ? 'bg-gray-800' : ''
              }`}
            >
              <div className={`text-xs font-medium truncate ${selectedNoteId === n.id ? 'text-purple-400' : 'text-gray-200'}`}>
                📄 {n.title}
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-0.5 mt-0.5">
                  {tags.slice(0, 3).map(tag => (
                    <span key={tag} className="text-xs bg-gray-700 text-gray-400 rounded px-1">{tag}</span>
                  ))}
                </div>
              )}
              <div className="text-xs text-gray-600 mt-0.5 truncate">
                {n.content ? n.content.slice(0, 50) : '（空筆記）'}
              </div>
              <div className="text-xs text-gray-600 mt-0.5">{formatDate(n.updated_at)}</div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
