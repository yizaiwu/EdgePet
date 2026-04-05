import { useState } from 'react';
import type { Pet } from '../../lib/types';
import { calcEvoProgress, nextRarityLabel } from '../../lib/evolution';
import { checkEvolution } from '../../lib/db';
import SettingsModal from './SettingsModal';

const SPECIES_EMOJI: Record<string, string> = {
  龍: '🐉', 貓: '🐱', 鳥: '🐦', 狐: '🦊', 兔: '🐰', 龜: '🐢',
  狼: '🐺', 虎: '🐯', 熊: '🐻', 鳳凰: '🦅', 獨角獸: '🦄', 幽靈: '👻',
};

interface Props { pet: Pet | null; cronTaskCount?: number; }

const RARITY_LABELS = ['★ 普通', '★★ 非凡', '★★★ 稀有', '★★★★ 史詩', '★★★★★ 傳說'];
const RARITY_COLORS = [
  'text-gray-400', 'text-green-400', 'text-blue-400', 'text-purple-400', 'text-yellow-400',
];

const ATTR_CONFIG = [
  { key: 'humor',      label: '幽默', color: 'bg-blue-400'   },
  { key: 'creativity', label: '創意', color: 'bg-purple-400' },
  { key: 'precision',  label: '精確', color: 'bg-green-400'  },
  { key: 'insight',    label: '洞察', color: 'bg-pink-400'   },
  { key: 'patience',   label: '耐心', color: 'bg-orange-400' },
] as const;

export default function PetPanel({ pet, cronTaskCount = 0 }: Props) {
  const [showSettings, setShowSettings] = useState(false);

  if (!pet) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
        尚未孵蛋…
      </div>
    );
  }

  const evoProgress = calcEvoProgress(pet);
  const isLegendary = pet.rarity >= 4;

  async function handleEvolve() {
    if (evoProgress < 100 || isLegendary) return;
    const result = await checkEvolution();
    if (!result.evolved) {
      if (result.reason === 'notReady') {
        alert(`還差 ${result.needs_days} 天日誌 和 ${result.needs_chat} 次對話才能進化。`);
      }
      return;
    }
    // 進化成功：pet:updated 已由 Rust emit，usePet 會自動刷新
  }

  return (
    <div data-testid="pet-panel" className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-3 text-sm">
      {/* 標題列：名稱、稀有度、齒輪 */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{SPECIES_EMOJI[pet.species] ?? '🐾'}</span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-white">{pet.name}</span>
              <span className={`text-xs ${RARITY_COLORS[pet.rarity]}`}>
                {RARITY_LABELS[pet.rarity]}
              </span>
            </div>
            <div className="text-xs text-gray-500">{pet.species}</div>
          </div>
        </div>
        <button
          onClick={() => setShowSettings(true)}
          className="text-gray-500 hover:text-gray-300 transition-colors p-1"
          title="設定"
        >
          ⚙
        </button>
      </div>

      {/* 屬性條 */}
      <div className="flex flex-col gap-1.5">
        {ATTR_CONFIG.map(({ key, label, color }) => {
          const val = pet[key] as number;
          return (
            <div key={key} className="flex items-center gap-2">
              <span className="text-gray-400 w-8 text-xs shrink-0">{label}</span>
              <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full ${color} rounded-full transition-all duration-500`}
                  style={{ width: `${val}%` }}
                />
              </div>
              <span className="text-gray-300 w-5 text-xs text-right tabular-nums">{val}</span>
            </div>
          );
        })}
      </div>

      {/* 底部資訊 */}
      <div className="flex items-center gap-3 text-xs text-gray-400 border-t border-gray-700 pt-2">
        <span>❤ 心跳</span>
        <span>⊕ 記憶 {pet.chat_count}</span>
        <span>⏰ 定時任務 {cronTaskCount}</span>
      </div>

      {/* 進化進度 */}
      {isLegendary ? (
        <div className="text-xs text-yellow-400 space-y-0.5">
          <div>★ 傳說最高等級</div>
          <div className="text-gray-400">
            已對話 {pet.chat_count} 次 ／ 日誌 {pet.journal_days} 天
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>進化進度</span>
            <span>下一級：{nextRarityLabel(pet.rarity)}</span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-blue-500 rounded-full transition-all duration-700"
              style={{ width: `${evoProgress}%` }}
            />
          </div>
          <button
            onClick={handleEvolve}
            disabled={evoProgress < 100}
            className={`mt-1 py-1.5 rounded text-xs font-medium transition-colors ${
              evoProgress >= 100
                ? 'bg-yellow-500 hover:bg-yellow-400 text-black animate-pulse ring-2 ring-yellow-300 cursor-pointer'
                : 'bg-gray-700 text-gray-500 cursor-not-allowed'
            }`}
          >
            ✨ 檢查進化
          </button>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal pet={pet} onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}
