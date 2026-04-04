import MDEditor from '@uiw/react-md-editor';

interface Props {
  date: string;
  content: string;
  saving: boolean;
  onChange: (val: string) => void;
}

export default function JournalEditor({ date, content, saving, onChange }: Props) {
  return (
    <div className="flex flex-col flex-1 min-w-0 h-full bg-gray-950">
      {/* 頂部工具列 */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-700 shrink-0">
        <span className="text-sm text-gray-300 font-medium">{date}</span>
        <span className="text-xs text-gray-500">
          {saving ? '儲存中…' : '已自動儲存'}
        </span>
      </div>

      {/* 編輯器 */}
      <div className="flex-1 overflow-hidden" data-color-mode="dark">
        <MDEditor
          value={content}
          onChange={val => onChange(val ?? '')}
          height="100%"
          preview="live"
          hideToolbar={false}
          style={{ height: '100%', background: 'transparent' }}
          textareaProps={{ placeholder: '開始撰寫今天的日誌…（Markdown 支援）' }}
        />
      </div>
    </div>
  );
}
