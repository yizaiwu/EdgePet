/**
 * ReminderPopupWindow - 提醒彈窗元件
 * 在 Tauri 原生子視窗中渲染（URL 帶 ?popup=1 參數）
 */
import { useState, useEffect } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { dismissReminder, snoozeReminder } from '../../lib/db';

export default function ReminderPopupWindow() {
  const params = new URLSearchParams(window.location.search);
  const reminderId = Number(params.get('reminderId') ?? '0');
  const reminderTitle = decodeURIComponent(params.get('reminderTitle') ?? '提醒');
  const [snoozeMinutes, setSnoozeMinutes] = useState(30);
  const [loading, setLoading] = useState(false);

  // 套用主視窗主題
  useEffect(() => {
    const theme = localStorage.getItem('ep_theme');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  async function handleDismiss() {
    if (loading) return;
    setLoading(true);
    try {
      await dismissReminder(reminderId);
    } finally {
      await getCurrentWindow().close();
    }
  }

  async function handleSnooze() {
    if (loading) return;
    setLoading(true);
    try {
      await snoozeReminder(reminderId, snoozeMinutes);
    } finally {
      await getCurrentWindow().close();
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-white dark:bg-gray-900 p-6 gap-4 select-none">
      {/* 鈴鐺圖示 */}
      <div className="text-4xl animate-bounce">🔔</div>

      {/* 標題 */}
      <h1 className="text-lg font-semibold text-gray-800 dark:text-gray-100 text-center leading-snug max-w-xs">
        {reminderTitle}
      </h1>

      {/* 貪睡設定 */}
      <div className="flex items-center gap-2 mt-2">
        <span className="text-sm text-gray-500 dark:text-gray-400">再</span>
        <input
          type="number"
          min={1}
          max={1440}
          value={snoozeMinutes}
          onChange={e => setSnoozeMinutes(Math.max(1, Number(e.target.value)))}
          className="w-16 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-center"
        />
        <span className="text-sm text-gray-500 dark:text-gray-400">分鐘後提醒我</span>
      </div>

      {/* 操作按鈕 */}
      <div className="flex gap-3 mt-2">
        <button
          onClick={handleSnooze}
          disabled={loading}
          className="px-4 py-2 text-sm rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 transition-colors"
        >
          貪睡
        </button>
        <button
          onClick={handleDismiss}
          disabled={loading}
          className="px-4 py-2 text-sm rounded bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50 transition-colors"
        >
          關閉
        </button>
      </div>
    </div>
  );
}
