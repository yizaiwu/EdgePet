import { confirm } from '@tauri-apps/plugin-dialog';
import { useState, useEffect, useRef, useCallback } from 'react';
import { getJournals, getJournal, saveJournal, deleteJournal, updatePet } from '../lib/db';
import type { JournalEntry, Pet } from '../lib/types';

// ── 關鍵詞對照表 ────────────────────────────────────────────────────────────
const KEYWORD_MAP: Record<keyof Pick<Pet, 'humor'|'creativity'|'precision'|'insight'|'patience'>, string[]> = {
  humor:      ['笑', '開心', '哈哈', '趣', '玩', '放鬆', '輕鬆', '幽默'],
  creativity: ['創意', '設計', '發明', '靈感', '想法', '構思', '創作', '新'],
  precision:  ['分析', '數據', '測試', 'bug', '修正', '精確', '檢查', '校對'],
  insight:    ['思考', '發現', '原因', '洞察', '理解', '反思', '觀察', '領悟'],
  patience:   ['等待', '持續', '練習', '進步', '耐心', '堅持', '規律', '每天'],
};

/**
 * 依關鍵詞比對日誌內容，回傳各屬性應增加的量（上限 +3）。
 * 若 lastJournalDate === today，回傳 null（今日已計分，不重複）。
 */
function calcKeywordBonus(
  content: string,
  lastJournalDate: string | null,
  today: string,
): Partial<Record<'humor'|'creativity'|'precision'|'insight'|'patience', number>> | null {
  if (lastJournalDate === today) return null; // 今日已計分
  const result: Partial<Record<'humor'|'creativity'|'precision'|'insight'|'patience', number>> = {};
  for (const [attr, keywords] of Object.entries(KEYWORD_MAP) as [keyof typeof KEYWORD_MAP, string[]][]) {
    const hits = keywords.filter(kw => content.includes(kw)).length;
    if (hits > 0) result[attr] = Math.min(hits, 3);
  }
  return result;
}

export function useJournal(pet: Pet | null, onPetUpdated?: () => void) {
  const today = new Date().toLocaleDateString('sv'); // YYYY-MM-DD

  const [journals, setJournals]         = useState<JournalEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [content, setContent]           = useState<string>('');
  const [saving, setSaving]             = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const petRef      = useRef<Pet | null>(null);
  petRef.current    = pet; // 永遠存最新 pet 引用，避免 closure 快取舊值

  // 載入日誌清單
  const loadJournals = useCallback(async () => {
    const list = await getJournals();
    setJournals(list);
  }, []);

  // 切換選取日期 → 載入對應內容
  const selectDate = useCallback(async (date: string) => {
    setSelectedDate(date);
    const entry = await getJournal(date);
    setContent(entry?.content ?? '');
  }, []);

  // 初始載入
  useEffect(() => {
    loadJournals();
    selectDate(today);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 自動儲存 debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSaving(true);
      try {
        await doSave(selectedDate, content);
      } finally {
        setSaving(false);
      }
    }, 1000);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, selectedDate]);

  async function doSave(date: string, text: string) {
    // 儲存日誌
    const saved = await saveJournal(date, text);
    // 更新清單（upsert 邏輯）
    setJournals(prev => {
      const idx = prev.findIndex(j => j.date === date);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev].sort((a, b) => b.date.localeCompare(a.date));
    });

    // ── pet 屬性加成（只在儲存今天的日誌時觸發；空白日誌略過）─────────
    const currentPet = petRef.current;
    if (!currentPet || date !== today || text.trim() === '') return;

    const bonus = calcKeywordBonus(text, currentPet.last_journal_date, today);
    // bonus === null 表示今日已計分，完全跳過
    if (bonus === null) return;

    // 構建 updatePet 的 payload
    const petUpdates: Parameters<typeof updatePet>[0] = {
      last_journal_date: today,
      journal_days: currentPet.journal_days + 1,
    };

    (Object.entries(bonus) as [keyof typeof bonus, number][]).forEach(([attr, delta]) => {
      (petUpdates as Record<string, unknown>)[attr] = Math.min((currentPet[attr] as number) + delta, 100);
    });

    await updatePet(petUpdates);
    onPetUpdated?.();
  }

  const handleDelete = useCallback(async (id: number, date: string) => {
    const ok = await confirm(`確定要刪除「${date}」的日誌？`, { title: '刪除日誌', kind: 'warning' });
    if (!ok) return;
    await deleteJournal(id);
    setJournals(prev => prev.filter(j => j.id !== id));
    if (date === selectedDate) {
      setContent('');
    }
  }, [selectedDate]);

  return {
    journals,
    selectedDate,
    content,
    saving,
    today,
    selectDate,
    setContent,
    handleDelete,
    reload: loadJournals,
  };
}
