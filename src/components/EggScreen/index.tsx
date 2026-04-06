import { useState } from 'react';
import { hatchPet } from '../../lib/db';
import type { Pet } from '../../lib/types';

const SPECIES_LIST = [
  { species: '龍',     emoji: '🐉', name: '小龍' },
  { species: '貓',     emoji: '🐱', name: '小咪' },
  { species: '鳥',     emoji: '🐦', name: '小風' },
  { species: '狐',     emoji: '🦊', name: '小狐' },
  { species: '兔',     emoji: '🐰', name: '小兔' },
  { species: '龜',     emoji: '🐢', name: '小龜' },
  { species: '狼',     emoji: '🐺', name: '小狼' },
  { species: '虎',     emoji: '🐯', name: '小虎' },
  { species: '熊',     emoji: '🐻', name: '小熊' },
  { species: '鳳凰',   emoji: '🦅', name: '小鳳' },
  { species: '獨角獸', emoji: '🦄', name: '小麒' },
  { species: '幽靈',   emoji: '👻', name: '小幽' },
] as const;

const RARITY_NAMES  = ['普通', '非凡', '稀有', '史詩', '傳說'];
const RARITY_COLORS = [
  'text-gray-400',
  'text-green-400',
  'text-blue-400',
  'text-purple-400',
  'text-yellow-400',
];

interface Props {
  onHatched: (pet: Pet) => void;
}

export default function EggScreen({ onHatched }: Props) {
  const [phase, setPhase] = useState<'idle' | 'cracking' | 'revealed'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    emoji: string;
    species: string;
    name: string;
    rarity: number;
  } | null>(null);

  async function handleClick() {
    if (phase !== 'idle') return;
    setPhase('cracking');

    await new Promise<void>(r => setTimeout(r, 1200));

    const ts = Date.now();
    const speciesIdx = Math.floor(ts / 100) % 12;
    const rarityRoll = ts % 100;
    let rarity: number;
    if      (rarityRoll <= 59) rarity = 0;
    else if (rarityRoll <= 84) rarity = 1;
    else if (rarityRoll <= 94) rarity = 2;
    else if (rarityRoll <= 98) rarity = 3;
    else                       rarity = 4;

    const picked = SPECIES_LIST[speciesIdx];
    setResult({ ...picked, rarity });
    setPhase('revealed');
  }

  async function handleConfirm() {
    if (!result || submitting) return;
    setSubmitting(true);
    try {
      const pet = await hatchPet(result.name, result.species, result.rarity);
      onHatched(pet);
    } catch {
      setSubmitting(false);
    }
  }

  return (
    <div data-testid="egg-screen" className="fixed inset-0 flex flex-col items-center justify-center bg-gray-950 text-white z-50">
      <h1 className="text-2xl font-bold mb-2 text-purple-300">EdgePet</h1>
      <p className="text-gray-500 text-sm mb-10">你的第一隻寵物正在等待孵化</p>

      {phase === 'idle' && (
        <button
          data-testid="hatch-btn"
          onClick={handleClick}
          className="text-8xl cursor-pointer hover:scale-110 transition-transform duration-200 select-none"
          title="點擊孵化"
        >
          🥚
        </button>
      )}

      {phase === 'cracking' && (
        <div className="text-8xl animate-bounce select-none">🥚</div>
      )}

      {phase === 'revealed' && result && (
        <div className="flex flex-col items-center gap-4">
          <div className="text-8xl animate-pulse select-none">{result.emoji}</div>
          <div className="text-center">
            <div className="text-xl font-bold">{result.name}</div>
            <div className="text-gray-400 text-sm">{result.species}</div>
            <div className={`text-sm mt-1 ${RARITY_COLORS[result.rarity]}`}>
              {'★'.repeat(result.rarity + 1)} {RARITY_NAMES[result.rarity]}
            </div>
          </div>
          <button
            data-testid="hatch-confirm-btn"
            onClick={handleConfirm}
            disabled={submitting}
            className="mt-4 px-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-semibold text-lg transition-colors"
          >
            {submitting ? '孵化中…' : '開始冒險！'}
          </button>
        </div>
      )}

      {phase === 'idle' && (
        <p className="mt-8 text-gray-500 text-sm animate-pulse">點擊蛋來孵化</p>
      )}

      <p className="absolute bottom-4 text-gray-400 text-sm">Made with ❤️ by 乙仔</p>
    </div>
  );
}
