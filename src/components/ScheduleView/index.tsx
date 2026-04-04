// src/components/ScheduleView/index.tsx
import { useState, useEffect, useCallback } from 'react';
import {
  getCronTasks, createCronTask, toggleCronTask,
  deleteCronTask, getTaskLogs, runCronTask,
} from '../../lib/db';
import type { CronTask, TaskLog } from '../../lib/types';

const ACTION_TYPE_LABELS: Record<string, string> = {
  heartbeat: '❤ 心跳（屬性 +1）',
};

export default function ScheduleView({ onTasksChanged }: { onTasksChanged?: () => void }) {
  const [tasks, setTasks]         = useState<CronTask[]>([]);
  const [selected, setSelected]   = useState<CronTask | null>(null);
  const [logs, setLogs]           = useState<TaskLog[]>([]);
  const [adding, setAdding]       = useState(false);
  const [newName, setNewName]     = useState('');
  const [newExpr, setNewExpr]     = useState('0 9 * * *');
  const [running, setRunning]     = useState(false);

  const loadTasks = useCallback(async () => {
    const list = await getCronTasks();
    setTasks(list);
    onTasksChanged?.();
  }, [onTasksChanged]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  const selectTask = useCallback(async (task: CronTask) => {
    setSelected(task);
    const logList = await getTaskLogs(task.id);
    setLogs(logList);
  }, []);

  async function handleCreate() {
    if (!newName.trim()) return;
    await createCronTask(newName.trim(), newExpr.trim() || '0 9 * * *', 'heartbeat');
    setNewName('');
    setNewExpr('0 9 * * *');
    setAdding(false);
    await loadTasks();
  }

  async function handleToggle(id: number) {
    await toggleCronTask(id);
    await loadTasks();
    if (selected?.id === id) {
      const updated = tasks.find(t => t.id === id);
      if (updated) setSelected({ ...updated, is_enabled: updated.is_enabled === 1 ? 0 : 1 });
    }
  }

  async function handleDelete(id: number) {
    await deleteCronTask(id);
    if (selected?.id === id) { setSelected(null); setLogs([]); }
    await loadTasks();
  }

  async function handleRun() {
    if (!selected) return;
    setRunning(true);
    try {
      await runCronTask(selected.id);
      const logList = await getTaskLogs(selected.id);
      setLogs(logList);
      await loadTasks();
      const refreshed = (await getCronTasks()).find(t => t.id === selected.id);
      if (refreshed) setSelected(refreshed);
    } finally {
      setRunning(false);
    }
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' });
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* 左欄：任務清單 */}
      <div className="w-52 shrink-0 flex flex-col border-r border-gray-700 bg-gray-900">
        <div className="flex items-center justify-between px-3 py-3 border-b border-gray-700">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">排程任務</span>
          <button
            onClick={() => setAdding(true)}
            className="text-purple-400 hover:text-purple-300 text-lg"
            title="新增任務"
          >+</button>
        </div>

        {/* 新增表單 */}
        {adding && (
          <div className="px-2 py-2 border-b border-gray-700 space-y-1.5">
            <input
              className="w-full bg-gray-800 rounded px-2 py-1 text-xs text-white outline-none"
              placeholder="任務名稱"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreate()}
              autoFocus
            />
            <input
              className="w-full bg-gray-800 rounded px-2 py-1 text-xs text-gray-300 font-mono outline-none"
              placeholder="Cron 表達式（如 0 9 * * *）"
              value={newExpr}
              onChange={e => setNewExpr(e.target.value)}
            />
            <div className="flex gap-1">
              <button
                onClick={handleCreate}
                className="flex-1 py-1 bg-purple-600 hover:bg-purple-500 rounded text-xs"
              >確認</button>
              <button
                onClick={() => { setAdding(false); setNewName(''); }}
                className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-gray-400"
              >取消</button>
            </div>
          </div>
        )}

        <ul className="flex-1 overflow-y-auto py-1">
          {tasks.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-gray-500">尚無排程任務</li>
          )}
          {tasks.map(task => (
            <li
              key={task.id}
              onClick={() => selectTask(task)}
              className={`group flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-gray-800 transition-colors ${
                selected?.id === task.id ? 'bg-gray-800 text-white' : 'text-gray-300'
              }`}
            >
              {/* 開關 */}
              <button
                onClick={e => { e.stopPropagation(); handleToggle(task.id); }}
                className={`w-7 h-4 rounded-full transition-colors shrink-0 ${
                  task.is_enabled ? 'bg-purple-600' : 'bg-gray-600'
                }`}
                title={task.is_enabled ? '停用' : '啟用'}
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs truncate">{task.name}</div>
                <div className="text-xs text-gray-500 font-mono truncate">{task.cron_expr}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* 中欄：詳情 */}
      <div className="flex-1 flex flex-col border-r border-gray-700 overflow-hidden">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
            選擇左側任務查看詳情
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-semibold text-white">{selected.name}</h2>
                <div className="text-xs text-gray-500 mt-0.5">
                  {ACTION_TYPE_LABELS[selected.action_type] ?? selected.action_type}
                </div>
              </div>
              <button
                onClick={() => handleDelete(selected.id)}
                className="text-red-500 hover:text-red-400 text-xs px-2 py-1 rounded hover:bg-red-900/20 transition-colors"
              >
                刪除
              </button>
            </div>

            <div className="bg-gray-800 rounded-lg p-3 space-y-2 text-sm">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Cron 表達式</span>
                <code className="text-purple-300 font-mono">{selected.cron_expr}</code>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">狀態</span>
                <span className={selected.is_enabled ? 'text-green-400' : 'text-gray-500'}>
                  {selected.is_enabled ? '已啟用' : '已停用'}
                </span>
              </div>
              {selected.last_run_at && (
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">上次執行</span>
                  <span className="text-gray-300">{formatDate(selected.last_run_at)}</span>
                </div>
              )}
            </div>

            <button
              onClick={handleRun}
              disabled={running}
              className="w-full py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 rounded text-sm font-medium transition-colors"
            >
              {running ? '執行中…' : '▶ 立即執行'}
            </button>
          </div>
        )}
      </div>

      {/* 右欄：執行記錄 */}
      <div className="w-52 shrink-0 flex flex-col bg-gray-900">
        <div className="px-3 py-3 border-b border-gray-700">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">執行記錄</span>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          {logs.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-gray-500">尚無記錄</div>
          )}
          {logs.map(log => (
            <div key={log.id} className="px-3 py-2 border-b border-gray-800 last:border-0">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${log.status === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                  {log.status === 'success' ? '✓' : '✗'} {log.status}
                </span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{formatDate(log.ran_at)}</div>
              {log.result && (
                <div className="text-xs text-gray-600 font-mono truncate mt-0.5">{log.result}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
