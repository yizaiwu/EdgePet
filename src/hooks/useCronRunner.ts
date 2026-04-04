import { useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { CronTask } from '../lib/types';
import { CronExpressionParser } from 'cron-parser';

const INTERVAL_MS = 60_000; // 60秒輪詢

function getMinuteKey(date: Date): string {
  // 取 YYYY-MM-DDTHH:MM，精度到分鐘，用於防重複比對
  return date.toISOString().slice(0, 16);
}

export function useCronRunner(tasks: CronTask[]) {
  const tasksRef = useRef<CronTask[]>(tasks);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);

  useEffect(() => {
    async function tick() {
      const now = new Date();
      const nowMinuteKey = getMinuteKey(now);

      for (const task of tasksRef.current) {
        if (!task.is_enabled) continue;

        // 比對 last_run_at：若已在本分鐘執行過，跳過
        if (task.last_run_at) {
          const lastKey = getMinuteKey(new Date(task.last_run_at));
          if (lastKey === nowMinuteKey) continue;
        }

        // 解析 cron 表達式，取下一次執行時間
        try {
          const interval = CronExpressionParser.parse(task.cron_expr, {
            currentDate: new Date(now.getTime() - INTERVAL_MS),
          });
          const nextDate = interval.next().toDate();
          if (nextDate <= now) {
            await invoke('run_cron_task', { id: task.id });
          }
        } catch {
          // cron_expr 無效，靜默跳過
        }
      }
    }

    tick(); // 立即執行一次
    const timer = setInterval(tick, INTERVAL_MS);
    return () => clearInterval(timer);
  }, []); // 僅在 mount 時設定 interval，tasks 透過 ref 更新
}
