export type AppTab = 'journal' | 'tasks' | 'schedule' | 'whiteboard';

interface Props {
  active: AppTab;
  onChange: (tab: AppTab) => void;
}

const TABS: { id: AppTab; label: string }[] = [
  { id: 'journal',    label: '📓 日誌' },
  { id: 'tasks',      label: '✅ 任務' },
  { id: 'schedule',   label: '📋 排程' },
  { id: 'whiteboard', label: '🖊 白板' },
];

export default function TabBar({ active, onChange }: Props) {
  return (
    <div className="h-10 shrink-0 flex items-center px-2 gap-1 border-b border-gray-700 bg-gray-900">
      {TABS.map(tab => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
            active === tab.id
              ? 'bg-gray-700 text-white'
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
