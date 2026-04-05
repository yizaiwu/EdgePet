import { useState } from 'react';
import type { NoteSummary, NoteDetail } from '../../lib/types';
import { getNote } from '../../lib/db';

interface Props {
  notes: NoteSummary[];
  selectedNoteId: number | null;
  onSelect: (note: NoteDetail) => void;
  onAdd: (title: string) => Promise<NoteDetail | null>;
  onDelete: (id: number) => void;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
}

function parseTags(tagsJson: string): string[] {
  try { return JSON.parse(tagsJson); } catch { return []; }
}

export default function NotesList({ notes, selectedNoteId, onSelect, onAdd, onDelete }: Props) {
  const [search, setSearch]     = useState('');
  const [adding, setAdding]     = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [error, setError]       = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; id: number; title: string } | null>(null);

  function handleRightClick(e: React.MouseEvent, n: NoteSummary) {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, id: n.id, title: n.title });
  }

  function closeMenu() { setContextMenu(null); }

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
            data-testid="note-title-input"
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
              data-testid="note-confirm-btn"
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
            data-testid="note-add-btn"
            onClick={() => setAdding(true)}
            className="w-full text-left text-xs text-purple-400 hover:text-purple-300"
          >+ 新增筆記</button>
        </div>
      )}

      {/* 筆記列表 */}
      <ul className="flex-1 overflow-y-auto py-1" onClick={closeMenu}>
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
              onContextMenu={e => handleRightClick(e, n)}
              className={`group px-2 py-2 cursor-pointer hover:bg-gray-800 transition-colors border-b border-gray-800 last:border-0 ${
                selectedNoteId === n.id ? 'bg-gray-800' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <div className={`text-xs font-medium truncate flex-1 ${ selectedNoteId === n.id ? 'text-purple-400' : 'text-gray-200' }`}>
                  📄 {n.title}
                </div>
                <button
                  onClick={e => { e.stopPropagation(); onDelete(n.id); }}
                  title="刪除"
                  className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 text-xs ml-1 shrink-0 transition-opacity"
                >✕</button>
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

      {/* 右鍵選單 */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-gray-800 border border-gray-600 rounded-lg shadow-xl py-1 w-36"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={e => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 text-xs text-gray-500 truncate">{contextMenu.title}</div>
          <div className="border-t border-gray-700 my-1" />
          <button
            className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-gray-700"
            onClick={() => { onDelete(contextMenu.id); closeMenu(); }}
          >
            🗑 刪除筆記
          </button>
        </div>
      )}
    </aside>
  );
}
