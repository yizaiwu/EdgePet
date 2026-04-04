use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct CronTask {
    pub id: i64,
    pub name: String,
    pub cron_expr: String,
    pub action_type: String,
    pub is_enabled: i64,
    pub last_run_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct TaskLog {
    pub id: i64,
    pub task_id: i64,
    pub status: String,
    pub result: Option<String>,
    pub ran_at: String,
}

#[tauri::command]
pub async fn get_cron_tasks(
    db: tauri::State<'_, AppDb>,
) -> Result<Vec<CronTask>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, CronTask>(
        "SELECT * FROM cron_tasks ORDER BY created_at DESC"
    )
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_cron_task(
    db: tauri::State<'_, AppDb>,
    name: String,
    cron_expr: String,
    action_type: String,
) -> Result<CronTask, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();
    // 只接受已知的 action_type，未知類型記錄 warning 但仍建立
    let action_type = match action_type.as_str() {
        "heartbeat" => "heartbeat",
        other => {
            eprintln!("警告：未知 action_type: {}", other);
            other
        }
    };
    sqlx::query(
        "INSERT INTO cron_tasks (name, cron_expr, action_type, is_enabled, last_run_at, created_at)
         VALUES (?, ?, ?, 1, NULL, ?)"
    )
    .bind(&name)
    .bind(&cron_expr)
    .bind(action_type)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, CronTask>(
        "SELECT * FROM cron_tasks ORDER BY id DESC LIMIT 1"
    )
    .fetch_one(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn toggle_cron_task(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query(
        "UPDATE cron_tasks SET is_enabled = CASE WHEN is_enabled = 1 THEN 0 ELSE 1 END WHERE id = ?"
    )
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn delete_cron_task(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;
    // 先刪 logs，再刪 task
    sqlx::query("DELETE FROM task_logs WHERE task_id = ?").bind(id).execute(pool).await.map_err(|e| e.to_string())?;
    sqlx::query("DELETE FROM cron_tasks WHERE id = ?").bind(id).execute(pool).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_task_logs(
    db: tauri::State<'_, AppDb>,
    task_id: i64,
) -> Result<Vec<TaskLog>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, TaskLog>(
        "SELECT * FROM task_logs WHERE task_id = ? ORDER BY ran_at DESC LIMIT 50"
    )
    .bind(task_id)
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

/// 手動執行 cron task（目前只支援 action_type = 'heartbeat'）
/// 呼叫執行後寫入 task_logs，更新 last_run_at
#[tauri::command]
pub async fn run_cron_task(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<serde_json::Value, String> {
    let pool = &db.0;

    // 取得 task
    let task: Option<CronTask> = sqlx::query_as(
        "SELECT * FROM cron_tasks WHERE id = ?"
    )
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(|e| e.to_string())?;

    let task = task.ok_or("找不到此排程任務")?;

    let ran_at = chrono::Utc::now().to_rfc3339();

    let (status, result_json) = match task.action_type.as_str() {
        "heartbeat" => {
            // 執行 heartbeat 邏輯
            let today = chrono::Local::now().format("%Y-%m-%d").to_string();
            let existing: Option<(i64,)> = sqlx::query_as(
                "SELECT id FROM heartbeat_logs WHERE date = ? LIMIT 1"
            )
            .bind(&today)
            .fetch_optional(pool)
            .await
            .map_err(|e| e.to_string())?;

            if existing.is_some() {
                ("success".to_string(), r#"{"skipped":true}"#.to_string())
            } else {
                sqlx::query(
                    "UPDATE pet SET
                        humor      = MIN(humor      + 1, 100),
                        creativity = MIN(creativity + 1, 100),
                        precision  = MIN(precision  + 1, 100),
                        insight    = MIN(insight    + 1, 100),
                        patience   = MIN(patience   + 1, 100)
                     WHERE id = 1"
                )
                .execute(pool)
                .await
                .map_err(|e| e.to_string())?;

                let result = r#"{"humor":1,"creativity":1,"precision":1,"insight":1,"patience":1}"#;
                sqlx::query(
                    "INSERT INTO heartbeat_logs (date, result, ran_at) VALUES (?, ?, ?)"
                )
                .bind(&today)
                .bind(result)
                .bind(&ran_at)
                .execute(pool)
                .await
                .map_err(|e| e.to_string())?;

                app.emit("pet:updated", ()).map_err(|e: tauri::Error| e.to_string())?;
                ("success".to_string(), result.to_string())
            }
        }
        other => {
            eprintln!("警告：未知 action_type，跳過執行: {}", other);
            ("success".to_string(), r#"{"skipped":true,"reason":"unknown_action_type"}"#.to_string())
        }
    };

    // 記錄執行 log
    sqlx::query(
        "INSERT INTO task_logs (task_id, status, result, ran_at) VALUES (?, ?, ?, ?)"
    )
    .bind(id)
    .bind(&status)
    .bind(&result_json)
    .bind(&ran_at)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    // 更新 last_run_at
    sqlx::query("UPDATE cron_tasks SET last_run_at = ? WHERE id = ?")
        .bind(&ran_at)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    Ok(serde_json::from_str(&result_json).unwrap_or(serde_json::json!({"status": status})))
}
