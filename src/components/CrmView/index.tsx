import { confirm } from '@tauri-apps/plugin-dialog';
import { useState, useEffect, useCallback } from 'react';
import type { Contact, Interaction } from '../../lib/types';
import {
  getContacts, createContact, updateContact, deleteContact,
  getInteractions, createInteraction, deleteInteraction,
} from '../../lib/db';

interface Props {
  onTodoAdded?: () => void;
}

const INTERACTION_TYPES = [
  { value: 'note',    label: '📝 備注' },
  { value: 'call',    label: '📞 電話' },
  { value: 'meeting', label: '🤝 會議' },
  { value: 'email',   label: '✉️ 郵件' },
];

const EMPTY_CONTACT = { name: '', company: '', role: '', email: '', phone: '', notes: '' };

export default function CrmView({ onTodoAdded }: Props) {
  const [contacts, setContacts]             = useState<Contact[]>([]);
  const [selected, setSelected]             = useState<Contact | null>(null);
  const [interactions, setInteractions]     = useState<Interaction[]>([]);
  const [editMode, setEditMode]             = useState(false);
  const [form, setForm]                     = useState(EMPTY_CONTACT);
  const [showNewContact, setShowNewContact] = useState(false);
  const [newForm, setNewForm]               = useState(EMPTY_CONTACT);
  const [showAddInteraction, setShowAddInteraction] = useState(false);
  const [interactionForm, setInteractionForm] = useState({
    type: 'note', summary: '', happened_at: new Date().toISOString().slice(0, 10), follow_up_date: '',
  });

  const loadContacts = useCallback(async () => {
    const list = await getContacts();
    setContacts(list);
  }, []);

  useEffect(() => { loadContacts(); }, [loadContacts]);

  async function handleSelectContact(c: Contact) {
    setSelected(c);
    setForm({ name: c.name, company: c.company, role: c.role, email: c.email, phone: c.phone, notes: c.notes });
    setEditMode(false);
    const list = await getInteractions(c.id);
    setInteractions(list);
    setShowAddInteraction(false);
  }

  async function handleSaveContact() {
    if (!selected) return;
    await updateContact(selected.id, form.name, form.company, form.role, form.email, form.phone, form.notes);
    await loadContacts();
    setSelected({ ...selected, ...form });
    setEditMode(false);
  }

  async function handleDeleteContact(id: number) {
    const ok = await confirm('確定要刪除此聯絡人及所有互動紀錄嗎？', { title: '刪除聯絡人', kind: 'warning' });
    if (!ok) return;
    await deleteContact(id);
    setSelected(null);
    setInteractions([]);
    await loadContacts();
  }

  async function handleCreateContact() {
    if (!newForm.name.trim()) return;
    const c = await createContact(newForm.name, newForm.company, newForm.role, newForm.email, newForm.phone, newForm.notes);
    await loadContacts();
    setShowNewContact(false);
    setNewForm(EMPTY_CONTACT);
    handleSelectContact(c);
  }

  async function handleAddInteraction() {
    if (!selected || !interactionForm.summary.trim()) return;
    await createInteraction(
      selected.id,
      interactionForm.type,
      interactionForm.summary,
      interactionForm.happened_at,
      interactionForm.follow_up_date || null,
    );
    const list = await getInteractions(selected.id);
    setInteractions(list);
    setShowAddInteraction(false);
    setInteractionForm({ type: 'note', summary: '', happened_at: new Date().toISOString().slice(0, 10), follow_up_date: '' });
    onTodoAdded?.();
  }

  async function handleDeleteInteraction(id: number) {
    const ok = await confirm('確定要刪除此筆互動紀錄？', { title: '刪除互動紀錄', kind: 'warning' });
    if (!ok) return;
    await deleteInteraction(id);
    if (selected) {
      const list = await getInteractions(selected.id);
      setInteractions(list);
    }
  }

  const inputCls = 'w-full bg-gray-800 rounded px-2 py-1.5 text-sm text-white outline-none focus:ring-1 focus:ring-purple-500';
  const labelCls = 'text-xs text-gray-400 mb-1';

  return (
    <div className="flex-1 flex overflow-hidden">

      {/* 左欄：聯絡人清單 */}
      <div className="w-56 shrink-0 flex flex-col border-r border-gray-700 bg-gray-900">
        <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
          <span className="text-xs font-semibold text-gray-300 uppercase tracking-wide">聯絡人</span>
          <button
            onClick={() => setShowNewContact(true)}
            className="text-xs px-2 py-1 bg-purple-600 hover:bg-purple-500 rounded transition-colors"
          >+ 新增</button>
        </div>

        {/* 新增聯絡人表單（行內） */}
        {showNewContact && (
          <div className="p-3 border-b border-gray-700 space-y-2 bg-gray-800">
            <input className={inputCls} placeholder="姓名 *" value={newForm.name} onChange={e => setNewForm(f => ({ ...f, name: e.target.value }))} />
            <input className={inputCls} placeholder="公司" value={newForm.company} onChange={e => setNewForm(f => ({ ...f, company: e.target.value }))} />
            <div className="flex gap-1">
              <button onClick={handleCreateContact} className="flex-1 py-1 text-xs bg-purple-600 hover:bg-purple-500 rounded">確認</button>
              <button onClick={() => { setShowNewContact(false); setNewForm(EMPTY_CONTACT); }} className="flex-1 py-1 text-xs bg-gray-600 hover:bg-gray-500 rounded">取消</button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {contacts.length === 0 && (
            <p className="text-center text-gray-600 text-xs pt-6">尚無聯絡人</p>
          )}
          {contacts.map(c => (
            <div
              key={c.id}
              onClick={() => handleSelectContact(c)}
              className={`px-3 py-2.5 cursor-pointer border-b border-gray-800 ${
                selected?.id === c.id ? 'bg-gray-700' : 'hover:bg-gray-800'
              }`}
            >
              <p className="text-sm font-medium text-white truncate">{c.name}</p>
              {c.company && <p className="text-xs text-gray-400 truncate">{c.company}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* 中欄：聯絡人詳情 */}
      <div className="w-72 shrink-0 flex flex-col border-r border-gray-700 bg-gray-900 overflow-y-auto">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">選擇聯絡人</div>
        ) : (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 shrink-0">
              <span className="text-sm font-semibold text-white">{selected.name}</span>
              <div className="flex gap-1">
                {!editMode ? (
                  <>
                    <button onClick={() => setEditMode(true)} className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">編輯</button>
                    <button onClick={() => handleDeleteContact(selected.id)} className="text-xs px-2 py-1 bg-red-800 hover:bg-red-700 rounded">刪除</button>
                  </>
                ) : (
                  <>
                    <button onClick={handleSaveContact} className="text-xs px-2 py-1 bg-purple-600 hover:bg-purple-500 rounded">儲存</button>
                    <button onClick={() => setEditMode(false)} className="text-xs px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">取消</button>
                  </>
                )}
              </div>
            </div>

            <div className="p-4 space-y-3 flex-1">
              {(['name', 'company', 'role', 'email', 'phone'] as const).map(field => (
                <div key={field}>
                  <p className={labelCls}>{{ name: '姓名', company: '公司', role: '職稱', email: 'Email', phone: '電話' }[field]}</p>
                  {editMode ? (
                    <input className={inputCls} value={form[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))} />
                  ) : (
                    <p className="text-sm text-white">{(selected as unknown as Record<string, string>)[field] || '—'}</p>
                  )}
                </div>
              ))}
              <div>
                <p className={labelCls}>備注</p>
                {editMode ? (
                  <textarea className={`${inputCls} h-20 resize-none`} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                ) : (
                  <p className="text-sm text-white whitespace-pre-wrap">{selected.notes || '—'}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 右欄：互動記錄 */}
      <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">選擇聯絡人以查看互動紀錄</div>
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 shrink-0">
              <span className="text-sm font-semibold text-gray-300">互動紀錄</span>
              <button
                onClick={() => setShowAddInteraction(v => !v)}
                className="text-xs px-3 py-1 bg-purple-600 hover:bg-purple-500 rounded transition-colors"
              >+ 新增</button>
            </div>

            {/* 新增互動表單 */}
            {showAddInteraction && (
              <div className="px-4 py-3 border-b border-gray-700 bg-gray-900 space-y-2">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <p className={labelCls}>類型</p>
                    <select
                      className={inputCls}
                      value={interactionForm.type}
                      onChange={e => setInteractionForm(f => ({ ...f, type: e.target.value }))}
                    >
                      {INTERACTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div className="flex-1">
                    <p className={labelCls}>日期</p>
                    <input
                      type="date"
                      className={inputCls}
                      value={interactionForm.happened_at}
                      onChange={e => setInteractionForm(f => ({ ...f, happened_at: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <p className={labelCls}>摘要</p>
                  <textarea
                    className={`${inputCls} h-16 resize-none`}
                    placeholder="本次互動的摘要..."
                    value={interactionForm.summary}
                    onChange={e => setInteractionForm(f => ({ ...f, summary: e.target.value }))}
                  />
                </div>
                <div>
                  <p className={labelCls}>後續追蹤日期（選填，自動建立 Todo）</p>
                  <input
                    type="date"
                    className={inputCls}
                    value={interactionForm.follow_up_date}
                    onChange={e => setInteractionForm(f => ({ ...f, follow_up_date: e.target.value }))}
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={handleAddInteraction} className="flex-1 py-1.5 text-xs bg-purple-600 hover:bg-purple-500 rounded">儲存</button>
                  <button onClick={() => setShowAddInteraction(false)} className="flex-1 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">取消</button>
                </div>
              </div>
            )}

            {/* 互動記錄列表 */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {interactions.length === 0 && (
                <p className="text-center text-gray-600 text-sm pt-6">尚無互動紀錄</p>
              )}
              {interactions.map(item => {
                const typeInfo = INTERACTION_TYPES.find(t => t.value === item.interaction_type) ?? INTERACTION_TYPES[0];
                return (
                  <div key={item.id} className="bg-gray-900 rounded-lg p-3 border border-gray-700">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-purple-400">{typeInfo.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">{item.happened_at}</span>
                        <button
                          onClick={() => handleDeleteInteraction(item.id)}
                          className="text-xs text-gray-600 hover:text-red-400 transition-colors"
                        >✕</button>
                      </div>
                    </div>
                    <p className="text-sm text-white whitespace-pre-wrap">{item.summary}</p>
                    {item.follow_up_date && (
                      <p className="text-xs text-amber-400 mt-1">⏰ 後續追蹤：{item.follow_up_date}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
