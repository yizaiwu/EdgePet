import type { Pet } from './types';

/** 各階段（rarity 0→1, 1→2, 2→3, 3→4）所需累計天數 and 對話次數 */
const EVO_THRESHOLDS = [
  { journal_days: 7,  chat_count: 20  }, // 普通 → 非凡
  { journal_days: 20, chat_count: 60  }, // 非凡 → 稀有
  { journal_days: 45, chat_count: 120 }, // 稀有 → 史詩
  { journal_days: 90, chat_count: 200 }, // 史詩 → 傳說
] as const;

/**
 * 計算進化進度（0–100）。
 * rarity = 4 時鎖定回傳 100。
 */
export function calcEvoProgress(pet: Pick<Pet, 'rarity' | 'journal_days' | 'chat_count'>): number {
  if (pet.rarity >= 4) return 100;
  const threshold = EVO_THRESHOLDS[pet.rarity];
  if (!threshold) return 0;
  const dayPct  = Math.min(pet.journal_days / threshold.journal_days, 1.0);
  const chatPct = Math.min(pet.chat_count   / threshold.chat_count,   1.0);
  return Math.floor((dayPct * 50) + (chatPct * 50));
}

/**
 * 取得下一階段稀有度名稱（用於 UI 顯示）
 */
export function nextRarityLabel(rarity: number): string {
  const labels = ['非凡', '稀有', '史詩', '傳說'];
  return labels[rarity] ?? '—';
}

export { EVO_THRESHOLDS };
