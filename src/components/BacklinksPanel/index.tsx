import { useEffect, useState } from 'react';
import { getBacklinks } from '../../lib/db';
import type { BacklinkItem } from '../../lib/types';

interface Props {
  targetType: 'note' | 'journal';
  targetId: number;
  onJumpToJournal?: (date: string) => void;
  onJumpToNote?: (id: number) => void;
}

export default function BacklinksPanel({ targetType, targetId, onJumpToJournal, onJumpToNote }: Props) {
  const [links, setLinks] = useState<BacklinkItem[]>([]);
  const [open, setOpen]   = useState(true);

  useEffect(() => {
    if (!targetId) return;
    getBacklinks(targetType, targetId).then(setLinks).catch(() => setLinks([]));
  }, [targetType, targetId]);

  function handleClick(link: BacklinkItem) {
    if (link.source_type === 'journal' && onJumpToJournal) {
      onJumpToJournal(link.source_title);
    } else if (link.source_type === 'note' && onJumpToNote) {
      onJumpToNote(link.source_id);
    }
  }

  return (
    <div className="border-t border-gray-700 shrink-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-xs text-gray-400 hover:text-gray-300 hover:bg-gray-800 transition-colors"
      >
        <span>反向連結（{links.length}）</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && links.length > 0 && (
        <ul className="max-h-40 overflow-y-auto border-t border-gray-800">
          {links.map(link => (
            <li
              key={`${link.source_type}-${link.source_id}`}
              onClick={() => handleClick(link)}
              className="flex flex-col px-3 py-2 hover:bg-gray-800 cursor-pointer border-b border-gray-800 last:border-0 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-xs">{link.source_type === 'journal' ? '💬' : '📄'}</span>
                <span className="text-xs text-gray-300 font-medium truncate">{link.source_title}</span>
              </div>
              {link.context && (
                <div className="text-xs text-gray-500 mt-0.5 truncate">{link.context}</div>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && links.length === 0 && (
        <div className="px-3 py-2 text-xs text-gray-600">無反向連結</div>
      )}
    </div>
  );
}
