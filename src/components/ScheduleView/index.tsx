/**
 * ScheduleView – 提醒管理 Tab（C1 改版）
 * 左欄：目前提醒列表；右欄：新增 / 編輯表單
 */
import { useState, useEffect, useCallback } from 'react';
import { listen } from '@tauri-apps/api/event';
import { confirm } from '@tauri-apps/plugin-dialog';
import { getReminders, createReminder, updateReminder, deleteReminder } from '../../lib/db';
import type { Reminder } from '../../lib/types';

function repeatLabel(type: string) {
  switch (type) {
    case 'daily':   return '每天';
    case 'weekly':  return '每週';
    case 'monthly': return '每月';
    default:        return '單次';
  }
}

function actionLabel(type: string) {
  return type === 'heartbeat' ? '❤️ 觸發心跳' : '—';
}

// 預設時間：明天此時
function defaultRemindAt() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16); // YYYY-MM-DDTHH:MM
}

export default function ScheduleView() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [title,       setTitle]      = useState('');
  const [remindAt,    setRemindAt]   = useState(defaultRemindAt);
  const [repeatType,  setRepeatType] = useState('none');
  const [actionType,  setActionType] = useState('none');
  const [submitting,  setSubmitting] = useState(false);
  const [error,       setError]      = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await getReminders();
    setReminders(data);
  }, []);

  useEffect(() => { load(); }, [load]);

  // 監聽貪睡新增提醒後的通知，自動重整清單
  useEffect(() => {
    const unlisten = listen('reminders:updated', () => { load(); });
    return () => { unlisten.then(fn => fn()); };
  }, [load]);

  function handleEdit(r: Reminder) {
    setEditingReminder(r);
    setTitle(r.title);
    setRemindAt(r.remind_at);
    setRepeatType(r.repeat_type);
    setActionType(r.action_type);
    setError(null);
  }

  function handleCancelEdit() {
    setEditingReminder(null);
    setTitle('');
    setRemindAt(defaultRemindAt());
    setRepeatType('none');
    setActionType('none');
    setError(null);
  }

  async function handleSave() {
    if (!title.trim()) { setError('請輸入提醒標題'); return; }
    if (!remindAt)     { setError('請選擇提醒時間'); return; }
    setError(null);
    setSubmitting(true);
    try {
      if (editingReminder) {
        await updateReminder(editingReminder.id, title.trim(), remindAt, repeatType, actionType);
        setEditingReminder(null);
      } else {
        await createReminder(title.trim(), remindAt, repeatType, actionType);
      }
      setTitle('');
      setRemindAt(defaultRemindAt());
      setRepeatType('none');
      setActionType('none');
      await load();
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    const ok = await confirm('確定刪除此提醒？', { title: '刪除提醒', kind: 'warning' });
    if (!ok) return;
    await deleteReminder(id);
    if (editingReminder?.id === id) handleCancelEdit();
    await load();
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* 左欄：提醒列表 */}
      <div className="w-80 shrink-0 flex flex-col border-r border-gray-800 overflow-y-auto">
        <div className="px-4 py-3 border-b border-gray-800 font-semibold text-gray-200 text-sm">
          🔔 我的提醒
        </div>
        {reminders.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-gray-600 text-sm p-6 text-center">
            目前沒有提醒<br />在右方新增第一個吧
          </div>
        ) : (
          <ul className="flex-1">
            {reminders.map(r => (
              <li
                key={r.id}
                className={`px-4 py-3 border-b border-gray-800 transition-colors hover:bg-gray-800/60 ${editingReminder?.id === r.id ? 'bg-indigo-900/30 border-l-2 border-l-indigo-500' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-100 truncate">{r.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{r.remind_at.replace('T', ' ')}</p>
                    <div className="flex gap-2 mt-1 text-xs text-gray-500">
                      <span>{repeatLabel(r.repeat_type)}</span>
                      {r.action_type !== 'none' && <span>{actionLabel(r.action_type)}</span>}
                      {r.snoozed_until && (
                        <span className="text-amber-500">貪睡中 ⏰</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 mt-0.5">
                    <button
                      onClick={() => handleEdit(r)}
                      className="text-gray-600 hover:text-indigo-400 transition-colors text-sm px-1"
                      title="編輯提醒"
                    >
                      ✏
                    </button>
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-gray-600 hover:text-red-400 transition-colors text-lg leading-none"
                      title="刪除提醒"
                    >
                      ×
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 右欄：新增 / 編輯表單 */}
      <div className="flex-1 flex flex-col p-6 overflow-y-auto">
        <div className="flex items-center gap-3 mb-5">
          <h2 className="text-base font-semibold text-gray-200">
            {editingReminder ? '編輯提醒' : '新增提醒'}
          </h2>
          {editingReminder && (
            <button
              onClick={handleCancelEdit}
              className="text-xs text-gray-500 hover:text-gray-300 px-2 py-0.5 rounded border border-gray-700 hover:border-gray-500 transition-colors"
            >
              ← 取消編輯
            </button>
          )}
        </div>

        <div className="flex flex-col gap-4 max-w-sm">
          {/* 標題 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">標題</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="提醒標題"
              className="w-full px-3 py-2 text-sm rounded bg-gray-800 border border-gray-700 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-indigo-500"
              onKeyDown={e => { if (e.key === 'Enter') handleSave(); }}
            />
          </div>

          {/* 提醒時間 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">提醒時間</label>
            <input
              type="datetime-local"
              value={remindAt}
              onChange={e => setRemindAt(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded bg-gray-800 border border-gray-700 text-gray-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* 重複類型 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">重複</label>
            <select
              value={repeatType}
              onChange={e => setRepeatType(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded bg-gray-800 border border-gray-700 text-gray-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="none">不重複（單次）</option>
              <option value="daily">每天</option>
              <option value="weekly">每週</option>
              <option value="monthly">每月</option>
            </select>
          </div>

          {/* 動作類型 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1">關閉時動作</label>
            <select
              value={actionType}
              onChange={e => setActionType(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded bg-gray-800 border border-gray-700 text-gray-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="none">無</option>
              <option value="heartbeat">❤️ 觸發心跳（屬性 +1）</option>
            </select>
          </div>

          {/* 錯誤訊息 */}
          {error && (
            <p className="text-xs text-red-400">{error}</p>
          )}

          {/* 送出 */}
          <button
            onClick={handleSave}
            disabled={submitting || !title.trim()}
            className="mt-1 px-4 py-2 text-sm rounded bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {submitting
              ? (editingReminder ? '儲存中…' : '新增中…')
              : (editingReminder ? '儲存變更' : '新增提醒')}
          </button>
        </div>

        {/* 說明 */}
        <p className="mt-8 text-xs text-gray-600 max-w-sm leading-relaxed">
          提醒到期時將彈出原生通知視窗，支援貪睡（延後 N 分鐘）或直接關閉。
          選擇「觸發心跳」動作，每次關閉提醒可讓寵物各屬性 +1。
        </p>
      </div>
    </div>
  );
}
