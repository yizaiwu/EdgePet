/**
 * src/lib/db.ts
 * 所有 SQLite CRUD 操作的唯一前端入口，透過 invoke() 呼叫 Rust commands。
 */
import { invoke } from '@tauri-apps/api/core';
import type { Pet, PetMutable, JournalEntry, ChatMessage, Todo, CronTask, TaskLog, NoteSummary, NoteDetail, BacklinkItem, Contact, Interaction, Reminder } from './types';

// ── Pet ────────────────────────────────────────────────────────────────────

/** 取得寵物資料；首次啟動（尚未孵蛋）回傳 null */
export async function getPet(): Promise<Pet | null> {
  return invoke<Pet | null>('get_pet');
}

/** 更新寵物可變欄位，Rust 端會 emit("pet:updated") */
export async function updatePet(updates: Partial<PetMutable>): Promise<void> {
  return invoke('update_pet', { updates });
}

/** 孵蛋：建立（或重置）寵物，Rust 端會 emit("pet:updated") */
export async function hatchPet(
  name: string,
  species: string,
  rarity: number,
): Promise<Pet> {
  return invoke<Pet>('hatch_pet', { name, species, rarity });
}

// ── Journal ────────────────────────────────────────────────────────────────

/** 取得全部日誌清單（依日期倒序） */
export async function getJournals(): Promise<JournalEntry[]> {
  return invoke<JournalEntry[]>('get_journals');
}

/** 依日期取得單筆日誌；不存在回傳 null */
export async function getJournal(date: string): Promise<JournalEntry | null> {
  return invoke<JournalEntry | null>('get_journal', { date });
}

/** 儲存或更新日誌（以 date 為唯一鍵，upser） */
export async function saveJournal(
  date: string,
  content: string,
): Promise<JournalEntry> {
  return invoke<JournalEntry>('save_journal', { date, content });
}

/** 依 id 刪除日誌 */
export async function deleteJournal(id: number): Promise<void> {
  return invoke('delete_journal', { id });
}

// ── Chat ───────────────────────────────────────────────────────────────────

/** 取得全部對話訊息（依時間正序） */
export async function getChatMessages(): Promise<ChatMessage[]> {
  return invoke<ChatMessage[]>('get_chat_messages');
}

/** 新增一則對話訊息，回傳帶有 id 的完整紀錄 */
export async function addChatMessage(
  role: 'user' | 'assistant',
  content: string,
): Promise<ChatMessage> {
  return invoke<ChatMessage>('add_chat_message', { role, content });
}

/** 清空全部對話紀錄 */
export async function clearChatMessages(): Promise<void> {
  return invoke('clear_chat_messages');
}

// ── Settings ───────────────────────────────────────────────────────────────

/** 取得設定值；不存在回傳 null */
export async function getSetting(key: string): Promise<string | null> {
  return invoke<string | null>('get_setting', { key });
}

/** 寫入（upsert）設定值 */
export async function setSetting(key: string, value: string): Promise<void> {
  return invoke('set_setting', { key, value });
}
// ── Todo ────────────────────────────────────────────────────────────────────────────

export async function getTodos(): Promise<Todo[]> {
  return invoke<Todo[]>('get_todos');
}
export async function createTodo(title: string, priority: 'normal' | 'high' = 'normal'): Promise<Todo> {
  return invoke<Todo>('create_todo', { title, priority });
}
export async function toggleTodo(id: number, petRefetch: boolean): Promise<void> {
  return invoke('toggle_todo', { id, petRefetch });
}
export async function updateTodo(id: number, priority: 'normal' | 'high'): Promise<void> {
  return invoke('update_todo', { id, priority });
}
export async function deleteTodo(id: number): Promise<void> {
  return invoke('delete_todo', { id });
}
// ── Heartbeat ──────────────────────────────────────────────────────────────

/** 執行心跳：5 項屬性各 +1；當日已執行則回傳 skipped: true */
export async function runHeartbeat(): Promise<{ skipped: boolean }> {
  return invoke('run_heartbeat');
}

// ── Evolution ──────────────────────────────────────────────────────────────

export interface EvoResult {
  evolved: boolean;
  reason?: string;
  new_rarity?: number;
  new_level?: number;
  evo_progress?: number;
  needs_days?: number;
  needs_chat?: number;
}

/** 檢查並執行進化；Rust 端會 emit("pet:updated") */
export async function checkEvolution(): Promise<EvoResult> {
  return invoke('check_evolution');
}

// ── Cron ────────────────────────────────────────────────────────────────────
export async function getCronTasks(): Promise<CronTask[]> {
  return invoke<CronTask[]>('get_cron_tasks');
}
export async function createCronTask(name: string, cronExpr: string, actionType: string): Promise<CronTask> {
  return invoke<CronTask>('create_cron_task', { name, cronExpr, actionType });
}
export async function toggleCronTask(id: number): Promise<void> {
  return invoke('toggle_cron_task', { id });
}
export async function deleteCronTask(id: number): Promise<void> {
  return invoke('delete_cron_task', { id });
}
export async function getTaskLogs(taskId: number): Promise<TaskLog[]> {
  return invoke<TaskLog[]>('get_task_logs', { taskId });
}
export async function runCronTask(id: number): Promise<unknown> {
  return invoke('run_cron_task', { id });
}

// ── Notes ────────────────────────────────────────────────────────────────────

export async function getNotes(): Promise<NoteSummary[]> {
  return invoke<NoteSummary[]>('get_notes');
}
export async function getNote(id: number): Promise<NoteDetail | null> {
  return invoke<NoteDetail | null>('get_note', { id });
}
export async function createNote(title: string, content: string): Promise<NoteDetail> {
  return invoke<NoteDetail>('create_note', { title, content });
}
export async function saveNote(id: number, title: string, content: string): Promise<void> {
  return invoke('save_note', { id, title, content });
}
export async function deleteNote(id: number): Promise<void> {
  return invoke('delete_note', { id });
}
export async function getBacklinks(targetType: string, targetId: number): Promise<BacklinkItem[]> {
  return invoke<BacklinkItem[]>('get_backlinks', { targetType, targetId });
}
export async function setNotesFolder(path: string): Promise<void> {
  return invoke('set_notes_folder', { path });
}

// ── CRM ────────────────────────────────────────────────────────────────────

export async function getContacts(): Promise<Contact[]> {
  return invoke<Contact[]>('get_contacts');
}
export async function createContact(
  name: string, company: string, role: string,
  email: string, phone: string, notes: string,
): Promise<Contact> {
  return invoke<Contact>('create_contact', { name, company, role, email, phone, notes });
}
export async function updateContact(
  id: number, name: string, company: string, role: string,
  email: string, phone: string, notes: string,
): Promise<void> {
  return invoke('update_contact', { id, name, company, role, email, phone, notes });
}
export async function deleteContact(id: number): Promise<void> {
  return invoke('delete_contact', { id });
}
export async function getInteractions(contactId: number): Promise<Interaction[]> {
  return invoke<Interaction[]>('get_interactions', { contactId });
}
export async function createInteraction(
  contactId: number,
  interactionType: string,
  summary: string,
  happenedAt: string,
  followUpDate: string | null,
): Promise<Interaction> {
  return invoke<Interaction>('create_interaction', {
    contactId, interactionType, summary, happenedAt, followUpDate
  });
}
export async function deleteInteraction(id: number): Promise<void> {
  return invoke('delete_interaction', { id });
}

// ── Reminders ────────────────────────────────────────────────────────────────────────

export async function getReminders(): Promise<Reminder[]> {
  return invoke<Reminder[]>('get_reminders');
}
export async function createReminder(
  title: string,
  remindAt: string,
  repeatType: string,
  actionType: string,
): Promise<Reminder> {
  return invoke<Reminder>('create_reminder', { title, remindAt, repeatType, actionType });
}
export async function updateReminder(
  id: number,
  title: string,
  remindAt: string,
  repeatType: string,
  actionType: string,
): Promise<Reminder> {
  return invoke<Reminder>('update_reminder', { id, title, remindAt, repeatType, actionType });
}
export async function deleteReminder(id: number): Promise<void> {
  return invoke('delete_reminder', { id });
}
export async function checkDueReminders(): Promise<Reminder[]> {
  return invoke<Reminder[]>('check_due_reminders');
}
export async function dismissReminder(id: number): Promise<void> {
  return invoke('dismiss_reminder', { id });
}
export async function snoozeReminder(id: number, minutes: number): Promise<void> {
  return invoke('snooze_reminder', { id, minutes });
}
