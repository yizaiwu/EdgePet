export type AppTab = 'journal' | 'tasks' | 'schedule' | 'crm';

interface Props {
  active: AppTab;
  onChange: (tab: AppTab) => void;
  theme: 'dark' | 'light';
  onThemeToggle: () => void;
}

const TABS: { id: AppTab; label: string }[] = [
  { id: 'journal',    label: '📓 日誌' },
  { id: 'tasks',      label: '✅ 任務' },
  { id: 'schedule',   label: '\u{1F514} 提醒' },
  { id: 'crm',        label: '📇 CRM' },
];

export default function TabBar({ active, onChange, theme, onThemeToggle }: Props) {
  return (
    <div className="h-10 shrink-0 flex items-center px-2 gap-1 border-b border-gray-700 bg-gray-900">
      {TABS.map(tab => (
        <button
          key={tab.id}
          data-testid={`tab-${tab.id}`}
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
      <button
        onClick={onThemeToggle}
        title={theme === 'dark' ? '切換明亮模式' : '切換深色模式'}
        className="ml-auto px-2 py-1.5 rounded text-sm text-gray-400 hover:text-gray-200 hover:bg-gray-800 transition-colors"
      >
        {theme === 'dark' ? '☀️' : '🌙'}
      </button>
    </div>
  );
}
