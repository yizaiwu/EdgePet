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

          // Tauri v2 label 只允許字母、數字、底線（禁止連字號）
          // 加入時間戳確保每次都是全新 label，避免字窗關閉後重建同名 label 失敗
          const label = `reminder_${r.id}_${Date.now()}`;
          // 使用完整 origin，確保開發與生產環境都能正確解析
          const origin = window.location.origin;
          const url = `${origin}/?popup=1&reminderId=${r.id}&reminderTitle=${encodeURIComponent(r.title)}`;

          try {
            const win = new WebviewWindow(label, {
              url,
              width: 380,
              height: 240,
              decorations: true,
              alwaysOnTop: true,
              resizable: false,
              title: `🔔 ${r.title}`,
              center: true,
            });

            // 視窗成功建立後才加入 openIds
            openIds.current.add(r.id);

            // 視窗關閉後移除，允許下次觸發時重新彈出
            win.once('tauri://destroyed', () => {
              openIds.current.delete(r.id);
            });
            win.once('tauri://error', () => {
              console.warn('[ReminderRunner] 視窗錯誤:', r.id);
              openIds.current.delete(r.id);
            });
          } catch (winErr) {
            console.warn('[ReminderRunner] 建立視窗失敗:', r.id, winErr);
          }
        }
      } catch (err) {
        console.warn('[ReminderRunner] 輪詢失敗:', err);
      }
    }

    // 啟動時立即執行一次，之後每 30 秒
    poll();
    const timer = setInterval(poll, 30_000);
    return () => clearInterval(timer);
  }, []);
}
