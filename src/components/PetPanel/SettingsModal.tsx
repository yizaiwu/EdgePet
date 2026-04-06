import { useState, useEffect } from 'react';
import type { Pet } from '../../lib/types';
import { getSetting, setSetting, updatePet, clearChatMessages } from '../../lib/db';
import { reloadWorker } from '../../lib/ai';
import { confirm } from '@tauri-apps/plugin-dialog';

interface Props {
  pet: Pet;
  onClose: () => void;
}

export default function SettingsModal({ pet, onClose }: Props) {
  const [petName,     setPetName]     = useState(pet.name);
  const [aiMode,      setAiMode]      = useState('local');
  const [modelPath,   setModelPath]   = useState('onnx-community/Qwen3-0.6B-ONNX');
  const [remoteUrl,   setRemoteUrl]   = useState('');
  const [remoteKey,   setRemoteKey]   = useState('');
  const [remoteModel, setRemoteModel] = useState('');
  const [sysPrompt,   setSysPrompt]   = useState('');
  const [histLimit,   setHistLimit]   = useState('20');
  const [theme,       setTheme]       = useState('dark');
  const [notesFolder, setNotesFolder] = useState('');
  const [workerReset, setWorkerReset] = useState(false);

  useEffect(() => {
    (async () => {
      const [mode, mp, ru, rk, rm, sp, hl, th, nf] = await Promise.all([
        getSetting('ai_mode'),
        getSetting('model_path'),
        getSetting('remote_base_url'),
        getSetting('remote_api_key'),
        getSetting('remote_model'),
        getSetting('system_prompt'),
        getSetting('chat_history_limit'),
        getSetting('theme'),
        getSetting('notes_folder'),
      ]);
      if (mode) setAiMode(mode);
      if (mp)   setModelPath(mp);
      if (ru)   setRemoteUrl(ru);
      if (rk)   setRemoteKey(rk);
      if (rm)   setRemoteModel(rm);
      if (sp)   setSysPrompt(sp);
      if (hl)   setHistLimit(hl);
      if (th) {
        setTheme(th);
        applyTheme(th);
      }
      if (nf !== null) setNotesFolder(nf);
    })();
  }, []);

  function applyTheme(t: string) {
    if (t === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }

  async function save(key: string, value: string) {
    await setSetting(key, value);
  }

  async function handleClearChat() {
    const ok = await confirm('確定要清除所有對話紀錄嗎？此操作無法復原，且不影響進化進度計數。', {
      title: '清除對話紀錄',
      kind: 'warning',
    });
    if (ok) {
      await clearChatMessages();
      window.dispatchEvent(new Event('chat:cleared'));
    }
  }

  async function handleThemeToggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
    await save('theme', next);
  }

  async function handleAiModeToggle() {
    const next = aiMode === 'local' ? 'remote' : 'local';
    setAiMode(next);
    await save('ai_mode', next);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="bg-gray-800 rounded-xl w-80 max-h-[80vh] overflow-y-auto p-4 flex flex-col gap-3 text-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-700 pb-2">
          <h2 className="font-semibold text-white">設定</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">✕</button>
        </div>

        {/* 寵物名稱 */}
        <label className="flex flex-col gap-1">
          <span className="text-gray-400 text-xs">寵物名稱</span>
          <input
            className="bg-gray-700 rounded px-2 py-1.5 text-white outline-none focus:ring-1 focus:ring-purple-500"
            value={petName}
            onChange={e => setPetName(e.target.value)}
            onBlur={async () => { await updatePet({ name: petName }); }}
          />
        </label>

        {/* AI 模式 */}
        <div className="flex items-center justify-between">
          <span className="text-gray-400 text-xs">AI 模式</span>
          <button
            onClick={handleAiModeToggle}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              aiMode === 'local'
                ? 'bg-purple-600 text-white'
                : 'bg-blue-600 text-white'
            }`}
          >
            {aiMode === 'local' ? '本地 ONNX' : '遠端 API'}
          </button>
        </div>

        {/* 本地模型路徑（僅 local 模式） */}
        {aiMode === 'local' && (
          <label className="flex flex-col gap-1">
            <span className="text-gray-400 text-xs">本地模型路徑</span>
            <input
              className="bg-gray-700 rounded px-2 py-1.5 text-white text-xs outline-none focus:ring-1 focus:ring-purple-500"
              value={modelPath}
              onChange={e => setModelPath(e.target.value)}
              onBlur={async () => {
                await save('model_path', modelPath);
                reloadWorker();
                setWorkerReset(true);
                setTimeout(() => setWorkerReset(false), 3000);
              }}
            />
            {workerReset && (
              <p className="text-xs text-green-400 mt-0.5">Worker 已重置，下次對話將重新載入模型</p>
            )}
          </label>
        )}

        {/* 遠端設定（僅 remote 模式） */}
        {aiMode === 'remote' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-gray-400 text-xs">Remote BaseURL</span>
              <input
                className="bg-gray-700 rounded px-2 py-1.5 text-white text-xs outline-none focus:ring-1 focus:ring-blue-500"
                value={remoteUrl}
                onChange={e => setRemoteUrl(e.target.value)}
                onBlur={async () => await save('remote_base_url', remoteUrl)}
                placeholder="https://api.openai.com/v1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-gray-400 text-xs">Remote API Key</span>
              <input
                type="password"
                className="bg-gray-700 rounded px-2 py-1.5 text-white text-xs outline-none focus:ring-1 focus:ring-blue-500"
                value={remoteKey}
                onChange={e => setRemoteKey(e.target.value)}
                onBlur={async () => await save('remote_api_key', remoteKey)}
                placeholder="sk-..."
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-gray-400 text-xs">Remote Model</span>
              <input
                className="bg-gray-700 rounded px-2 py-1.5 text-white text-xs outline-none focus:ring-1 focus:ring-blue-500"
                value={remoteModel}
                onChange={e => setRemoteModel(e.target.value)}
                onBlur={async () => await save('remote_model', remoteModel)}
                placeholder="gpt-4o-mini"
              />
            </label>
          </>
        )}

        {/* System Prompt */}
        <label className="flex flex-col gap-1">
          <span className="text-gray-400 text-xs">System Prompt（空白使用預設）</span>
          <textarea
            rows={4}
            className="bg-gray-700 rounded px-2 py-1.5 text-white text-xs resize-none outline-none focus:ring-1 focus:ring-purple-500"
            value={sysPrompt}
            onChange={e => setSysPrompt(e.target.value)}
            onBlur={async () => await save('system_prompt', sysPrompt)}
          />
        </label>

        {/* 聊天歷史條數 */}
        <label className="flex items-center justify-between gap-2">
          <span className="text-gray-400 text-xs">聊天歷史條數</span>
          <input
            type="number"
            min={1}
            max={100}
            className="bg-gray-700 rounded px-2 py-1 w-16 text-white text-xs outline-none focus:ring-1 focus:ring-purple-500"
            value={histLimit}
            onChange={e => setHistLimit(e.target.value)}
            onBlur={async () => await save('chat_history_limit', histLimit)}
          />
        </label>

        {/* 主題切換 */}
        <div className="flex items-center justify-between">
          <span className="text-gray-400 text-xs">深色主題</span>
          <button
            onClick={handleThemeToggle}
            className={`w-10 h-5 rounded-full transition-colors flex items-center px-0.5 ${
              theme === 'dark' ? 'bg-purple-600 justify-end' : 'bg-gray-600 justify-start'
            }`}
          >
            <span className="w-4 h-4 bg-white rounded-full shadow" />
          </button>
        </div>

        {/* 筆記備份資料夾 */}
        <div className="flex flex-col gap-1">
          <span className="text-gray-400 text-xs">筆記備份資料夾（空白使用預設）</span>
          <div className="flex gap-1">
            <input
              className="flex-1 bg-gray-700 rounded px-2 py-1.5 text-white text-xs outline-none focus:ring-1 focus:ring-purple-500"
              value={notesFolder}
              onChange={e => setNotesFolder(e.target.value)}
              onBlur={async () => {
                await setSetting('notes_folder', notesFolder);
                const { setNotesFolder: setNotesFolderDB } = await import('../../lib/db');
                await setNotesFolderDB(notesFolder);
              }}
              placeholder="例如 C:\Users\user\Documents\EdgePet"
            />
            <button
              type="button"
              onClick={async () => {
                const { open } = await import('@tauri-apps/plugin-dialog');
                const folder = await open({ directory: true, multiple: false, title: '選擇筆記備份資料夾' });
                if (folder && typeof folder === 'string') {
                  setNotesFolder(folder);
                  await setSetting('notes_folder', folder);
                  const { setNotesFolder: setNotesFolderDB } = await import('../../lib/db');
                  await setNotesFolderDB(folder);
                }
              }}
              className="px-2 py-1.5 bg-gray-600 hover:bg-gray-500 text-white text-xs rounded transition-colors whitespace-nowrap"
            >
              選擇…
            </button>
          </div>
        </div>

        {/* 清除對話紀錄 */}
        <button
          onClick={handleClearChat}
          className="mt-1 py-2 bg-red-800 hover:bg-red-700 text-red-200 rounded text-xs font-medium transition-colors"
        >
          清除對話紀錄
        </button>
      </div>
    </div>
  );
}
