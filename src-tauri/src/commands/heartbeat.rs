use crate::AppDb;
use serde_json::json;
use tauri::{AppHandle, Emitter};

#[tauri::command]
pub async fn run_heartbeat(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
) -> Result<serde_json::Value, String> {
    let pool = &db.0;
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();

    // 去重：今日已執行則跳過
    let existing: Option<(i64,)> = sqlx::query_as(
        "SELECT id FROM heartbeat_logs WHERE date = ? LIMIT 1",
    )
    .bind(&today)
    .fetch_optional(pool)
    .await
    .map_err(|e| e.to_string())?;

    if existing.is_some() {
        return Ok(json!({ "skipped": true }));
    }

    // 更新 pet：5 項屬性各 +1（MIN 避免超 100）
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

    // 記錄執行紀錄
    let result_json =
        r#"{"humor":1,"creativity":1,"precision":1,"insight":1,"patience":1}"#;
    let ran_at = chrono::Utc::now().to_rfc3339();
    sqlx::query(
        "INSERT INTO heartbeat_logs (date, result, ran_at) VALUES (?, ?, ?)",
    )
    .bind(&today)
    .bind(result_json)
    .bind(&ran_at)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    app.emit("pet:updated", ())
        .map_err(|e: tauri::Error| e.to_string())?;

    Ok(json!({
        "skipped": false,
        "humor": 1, "creativity": 1, "precision": 1, "insight": 1, "patience": 1
    }))
}
