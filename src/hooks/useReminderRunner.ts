/**
 * useReminderRunner
 * 每 30 秒輪詢 check_due_reminders，到期時開啟 Tauri 原生子視窗彈窗。
 */
import { useEffect, useRef } from 'react';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { checkDueReminders } from '../lib/db';

export function useReminderRunner() {
  // 記錄已開啟的提醒視窗 id，避免重複彈出
  const openIds = useRef<Set<number>>(new Set());

  useEffect(() => {
    async function poll() {
      try {
        const due = await checkDueReminders();
        for (const r of due) {
          if (openIds.current.has(r.id)) continue;
          openIds.current.add(r.id);

          const label = `reminder-${r.id}`;
          const url = `/?popup=1&reminderId=${r.id}&reminderTitle=${encodeURIComponent(r.title)}`;

          const win = new WebviewWindow(label, {
            url,
            width: 380,
            height: 240,
            decorations: false,
            alwaysOnTop: true,
            resizable: false,
            title: r.title,
            center: true,
          });

          // 視窗關閉後從集合移除，允許下次觸發時重新彈出
          win.once('tauri://destroyed', () => {
            openIds.current.delete(r.id);
          });
        }
      } catch {
        // 靜默失敗，不阻斷使用者操作
      }
    }

    // 啟動時立即執行一次，之後每 30 秒
    poll();
    const timer = setInterval(poll, 30_000);
    return () => clearInterval(timer);
  }, []);
}
