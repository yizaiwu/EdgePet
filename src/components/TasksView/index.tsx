import { useState } from 'react';
import type { Todo } from '../../lib/types';
import { useTodos } from '../../hooks/useTodos';

interface Props {
  onPetUpdated: () => void;
}

export default function TasksView({ onPetUpdated }: Props) {
  const { todos, input, setInput, handleAdd, handleToggle, handleSetPriority, handleDelete } = useTodos(onPetUpdated);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; id: number; priority: 'normal' | 'high' } | null>(null);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleAdd();
  }

  function handleRightClick(e: React.MouseEvent, todo: Todo) {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, id: todo.id, priority: todo.priority });
  }

  function closeMenu() { setContextMenu(null); }

  return (
    <div className="flex-1 flex flex-col overflow-hidden" onClick={closeMenu}>
      {/* 頂部輸入列 */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-700 shrink-0">
        <input
          className="flex-1 bg-gray-800 rounded px-3 py-2 text-sm text-white outline-none focus:ring-1 focus:ring-purple-500 placeholder-gray-500"
          placeholder="新增待辦事項…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button
          onClick={handleAdd}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 rounded text-sm font-medium transition-colors"
        >
          + 新增
        </button>
      </div>

      {/* 任務列表 */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {todos.length === 0 && (
          <p className="text-center text-gray-500 text-sm pt-8">尚無待辦事項</p>
        )}
        {todos.map(todo => (
          <div
            key={todo.id}
            onContextMenu={e => handleRightClick(e, todo)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors cursor-pointer group ${
              todo.is_done
                ? 'bg-gray-800/50 border-gray-700/50 opacity-60'
                : 'bg-gray-800 border-gray-700 hover:border-gray-600'
            }`}
            onClick={() => handleToggle(todo.id, todo.is_done)}
          >
            {/* 勾選框 */}
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
              todo.is_done
                ? 'bg-green-500 border-green-500 text-white'
                : 'border-gray-500 group-hover:border-purple-400'
            }`}>
              {todo.is_done ? <span className="text-xs">✓</span> : null}
            </div>

            {/* 標題 */}
            <span className={`flex-1 text-sm ${todo.is_done ? 'line-through text-gray-500' : 'text-gray-200'}`}>
              {todo.title}
            </span>

            {/* Priority badge */}
            {todo.priority === 'high' && !todo.is_done && (
              <span className="text-xs text-red-400 font-medium">High</span>
            )}
          </div>
        ))}
      </div>

      {/* 右鍵選單 */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-gray-800 border border-gray-600 rounded-lg shadow-xl py-1 w-40"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={e => e.stopPropagation()}
        >
          {contextMenu.priority !== 'high' ? (
            <button
              className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-gray-700"
              onClick={() => { handleSetPriority(contextMenu.id, 'high'); closeMenu(); }}
            >
              設為 High
            </button>
          ) : (
            <button
              className="w-full text-left px-3 py-2 text-sm text-gray-300 hover:bg-gray-700"
              onClick={() => { handleSetPriority(contextMenu.id, 'normal'); closeMenu(); }}
            >
              取消 High
            </button>
          )}
          <div className="border-t border-gray-700 my-1" />
          <button
            className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-gray-700"
            onClick={() => { handleDelete(contextMenu.id); closeMenu(); }}
          >
            刪除
          </button>
        </div>
      )}
    </div>
  );
}
