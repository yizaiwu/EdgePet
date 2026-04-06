use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct Reminder {
    pub id: i64,
    pub title: String,
    pub remind_at: String,
    pub repeat_type: String,
    pub action_type: String,
    pub is_active: i64,
    pub snoozed_until: Option<String>,
    pub last_reminded_at: Option<String>,
    pub created_at: String,
}

#[tauri::command]
pub async fn get_reminders(db: tauri::State<'_, AppDb>) -> Result<Vec<Reminder>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, Reminder>(
        "SELECT * FROM reminders WHERE is_active = 1 ORDER BY remind_at ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_reminder(
    db: tauri::State<'_, AppDb>,
    title: String,
    remind_at: String,
    repeat_type: String,
    action_type: String,
) -> Result<Reminder, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();

    let repeat_type = match repeat_type.as_str() {
        "daily" | "weekly" | "monthly" => repeat_type.as_str(),
        _ => "none",
    };
    let action_type = match action_type.as_str() {
        "heartbeat" => "heartbeat",
        _ => "none",
    };

    sqlx::query(
        "INSERT INTO reminders (title, remind_at, repeat_type, action_type, is_active, snoozed_until, last_reminded_at, created_at)
         VALUES (?, ?, ?, ?, 1, NULL, NULL, ?)",
    )
    .bind(&title)
    .bind(&remind_at)
    .bind(repeat_type)
    .bind(action_type)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, Reminder>("SELECT * FROM reminders ORDER BY id DESC LIMIT 1")
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_reminder(db: tauri::State<'_, AppDb>, id: i64) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query("DELETE FROM reminders WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn update_reminder(
    db: tauri::State<'_, AppDb>,
    id: i64,
    title: String,
    remind_at: String,
    repeat_type: String,
    action_type: String,
) -> Result<Reminder, String> {
    let pool = &db.0;
    let repeat_type = match repeat_type.as_str() {
        "daily" | "weekly" | "monthly" => repeat_type.as_str(),
        _ => "none",
    };
    let action_type = match action_type.as_str() {
        "heartbeat" => "heartbeat",
        _ => "none",
    };
    sqlx::query(
        "UPDATE reminders SET title = ?, remind_at = ?, repeat_type = ?, action_type = ?,
         snoozed_until = NULL WHERE id = ?",
    )
    .bind(&title)
    .bind(&remind_at)
    .bind(repeat_type)
    .bind(action_type)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, Reminder>("SELECT * FROM reminders WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())
}

/// 回傳所有已到期且尚未貪睡的活躍提醒
#[tauri::command]
pub async fn check_due_reminders(db: tauri::State<'_, AppDb>) -> Result<Vec<Reminder>, String> {
    let pool = &db.0;
    // 取本地時間 YYYY-MM-DDTHH:MM
    let now = chrono::Local::now().format("%Y-%m-%dT%H:%M").to_string();
    sqlx::query_as::<_, Reminder>(
        "SELECT * FROM reminders
         WHERE is_active = 1
           AND remind_at <= ?
           AND (snoozed_until IS NULL OR snoozed_until <= ?)",
    )
    .bind(&now)
    .bind(&now)
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

/// 關閉提醒：
/// - none：is_active = 0
/// - daily/weekly/monthly：推進 remind_at 到下次，重置 snoozed_until
/// - action_type = heartbeat：額外執行心跳邏輯
#[tauri::command]
pub async fn dismiss_reminder(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;

    let reminder: Reminder = sqlx::query_as("SELECT * FROM reminders WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())?;

    let now_iso = chrono::Utc::now().to_rfc3339();

    // 執行 heartbeat 動作
    if reminder.action_type == "heartbeat" {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let existing: Option<(i64,)> = sqlx::query_as(
            "SELECT id FROM heartbeat_logs WHERE date = ? LIMIT 1",
        )
        .bind(&today)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())?;

        if existing.is_none() {
            sqlx::query(
                "UPDATE pet SET
                    humor      = MIN(humor      + 1, 100),
                    creativity = MIN(creativity + 1, 100),
                    precision  = MIN(precision  + 1, 100),
                    insight    = MIN(insight    + 1, 100),
                    patience   = MIN(patience   + 1, 100)
                 WHERE id = 1",
            )
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;

            let result = r#"{"humor":1,"creativity":1,"precision":1,"insight":1,"patience":1}"#;
            sqlx::query(
                "INSERT INTO heartbeat_logs (date, result, ran_at) VALUES (?, ?, ?)",
            )
            .bind(&today)
            .bind(result)
            .bind(&now_iso)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;

            let _ = app.emit("pet:updated", ());
        }
    }

    // 更新 last_reminded_at
    sqlx::query("UPDATE reminders SET last_reminded_at = ? WHERE id = ?")
        .bind(&now_iso)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    match reminder.repeat_type.as_str() {
        "daily" | "weekly" | "monthly" => {
            let next = advance_remind_at(&reminder.remind_at, &reminder.repeat_type);
            sqlx::query(
                "UPDATE reminders SET remind_at = ?, snoozed_until = NULL WHERE id = ?",
            )
            .bind(&next)
            .bind(id)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
        }
        _ => {
            // none：停用
            sqlx::query("UPDATE reminders SET is_active = 0 WHERE id = ?")
                .bind(id)
                .execute(pool)
                .await
                .map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

/// 貪睡提醒：
/// 1. 保留原始提醒完整不變，僅設定 snoozed_until 防止貪睡期間重複彈出
/// 2. 新增一筆獨立的一次性提醒到 now + minutes，讓使用者在指定時間再次收到通知
/// 3. 發送 "reminders:updated" 事件通知主視窗重整提醒清單
/// 原始提醒繼續顯示在清單，由使用者自行決定是否刪除
#[tauri::command]
pub async fn snooze_reminder(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
    minutes: i64,
) -> Result<(), String> {
    let pool = &db.0;

    // 讀取原始提醒，取得標題與動作類型以便複製給新提醒
    let reminder: Reminder = sqlx::query_as("SELECT * FROM reminders WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())?;

    let snooze_at = (chrono::Local::now() + chrono::Duration::minutes(minutes))
        .format("%Y-%m-%dT%H:%M")
        .to_string();
    let now_iso = chrono::Utc::now().to_rfc3339();

    // 在原始提醒設定 snoozed_until，避免貪睡期間持續觸發彈窗
    sqlx::query("UPDATE reminders SET snoozed_until = ? WHERE id = ?")
        .bind(&snooze_at)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    // 新增獨立的一次性貪睡提醒，繼承原始標題與動作類型
    sqlx::query(
        "INSERT INTO reminders
         (title, remind_at, repeat_type, action_type, is_active, snoozed_until, last_reminded_at, created_at)
         VALUES (?, ?, 'none', ?, 1, NULL, NULL, ?)",
    )
    .bind(&reminder.title)
    .bind(&snooze_at)
    .bind(&reminder.action_type)
    .bind(&now_iso)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    // 通知主視窗重整提醒清單
    let _ = app.emit("reminders:updated", ());

    Ok(())
}
fn advance_remind_at(remind_at: &str, repeat_type: &str) -> String {
    // remind_at 格式：YYYY-MM-DDTHH:MM
    use chrono::{Datelike, NaiveDateTime};
    let dt = NaiveDateTime::parse_from_str(remind_at, "%Y-%m-%dT%H:%M")
        .unwrap_or_else(|_| chrono::Local::now().naive_local());
    let next = match repeat_type {
        "daily"   => dt + chrono::Duration::days(1),
        "weekly"  => dt + chrono::Duration::weeks(1),
        "monthly" => {
            // 推進一個月（同日期，可能 28/30/31 調整）
            let year  = dt.year() + (dt.month() as i32 / 12);
            let month = (dt.month() % 12) + 1;
            let day   = dt.day().min(days_in_month(year, month));
            dt.with_year(year)
              .and_then(|d: NaiveDateTime| d.with_month(month))
              .and_then(|d: NaiveDateTime| d.with_day(day))
              .unwrap_or(dt + chrono::Duration::days(30))
        }
        _ => dt + chrono::Duration::days(1),
    };
    next.format("%Y-%m-%dT%H:%M").to_string()
}

fn days_in_month(year: i32, month: u32) -> u32 {
    use chrono::{Datelike, NaiveDate};
    NaiveDate::from_ymd_opt(
        if month == 12 { year + 1 } else { year },
        if month == 12 { 1 } else { month + 1 },
        1,
    )
    .and_then(|d| d.pred_opt())
    .map(|d| d.day())
    .unwrap_or(30)
}
