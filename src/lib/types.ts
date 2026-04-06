/** 寵物資料（對應 SQLite pet 表） */
export interface Pet {
  id: number;
  name: string;
  species: string;
  /** 0=普通 1=非凡 2=稀有 3=史詩 4=傳說 */
  rarity: number;
  /** 孵化後=1，每次進化+1，最高5 */
  level: number;
  humor: number;
  creativity: number;
  precision: number;
  insight: number;
  patience: number;
  evo_progress: number;
  chat_count: number;
  journal_days: number;
  last_journal_date: string | null;  last_todo_date: string | null;
  last_note_date: string | null;
  last_crm_date: string | null;  created_at: string;
}

/** 可更新的 Pet 欄位（排除 id / species / created_at） */
export type PetMutable = Omit<Pet, 'id' | 'species' | 'created_at'>;

/** 日誌條目（對應 SQLite journals 表） */
export interface JournalEntry {
  id: number;
  /** YYYY-MM-DD */
  date: string;
  content: string;
  created_at: string;
  updated_at: string;
}

/** 待辦事項（對應 SQLite todos 表） */
export interface Todo {
  id: number;
  title: string;
  is_done: number;  // 0 | 1
  priority: 'normal' | 'high';
  done_at: string | null;
  created_at: string;
}

/** Cron 排程任務（對應 SQLite cron_tasks 表） */
export interface CronTask {
  id: number;
  name: string;
  cron_expr: string;
  action_type: string;
  is_enabled: number;  // 0 | 1
  last_run_at: string | null;
  created_at: string;
}

/** 排程執行記錄（對應 SQLite task_logs 表） */
export interface TaskLog {
  id: number;
  task_id: number;
  status: string;
  result: string | null;
  ran_at: string;
}

/** AI 對話訊息（對應 SQLite chat_messages 表） */
export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

/** NoteSummary（列表用） */
export interface NoteSummary {
  id: number;
  title: string;
  tags: string;       // JSON array string
  content: string;    // 全文，前端截取前 50 字預覽
  updated_at: string;
}

/** NoteDetail（編輯用） */
export interface NoteDetail {
  id: number;
  title: string;
  content: string;
  tags: string;
  created_at: string;
  updated_at: string;
}

/** BacklinkItem（反向連結） */
export interface BacklinkItem {
  source_type: string;
  source_id: number;
  source_title: string;
  target_ref: string;
  context: string;
}

/** CRM 聯絡人 */
export interface Contact {
  id: number;
  name: string;
  company: string;
  role: string;
  email: string;
  phone: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

/** CRM 互動記錄 */
export interface Interaction {
  id: number;
  contact_id: number;
  interaction_type: string;  // 'note' | 'call' | 'meeting' | 'email'
  summary: string;
  happened_at: string;
  follow_up_date: string | null;
  created_at: string;
}

/** 提醒事項（對應 SQLite reminders 表） */
export interface Reminder {
  id: number;
  title: string;
  /** YYYY-MM-DDTHH:MM 本地時間 */
  remind_at: string;
  /** 'none' | 'daily' | 'weekly' | 'monthly' */
  repeat_type: string;
  /** 'none' | 'heartbeat' */
  action_type: string;
  is_active: number;  // 0 | 1
  snoozed_until: string | null;
  last_reminded_at: string | null;
  created_at: string;
}
