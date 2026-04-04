use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct Todo {
    pub id: i64,
    pub title: String,
    pub is_done: i64,      // 0 = false, 1 = true
    pub priority: String,  // 'normal' | 'high'
    pub done_at: Option<String>,
    pub created_at: String,
}

#[tauri::command]
pub async fn get_todos(db: tauri::State<'_, AppDb>) -> Result<Vec<Todo>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, Todo>(
        "SELECT * FROM todos ORDER BY is_done ASC, created_at DESC"
    )
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_todo(
    db: tauri::State<'_, AppDb>,
    title: String,
    priority: String,
) -> Result<Todo, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();
    let priority = if priority == "high" { "high" } else { "normal" };

    sqlx::query(
        "INSERT INTO todos (title, is_done, priority, done_at, created_at)
         VALUES (?, 0, ?, NULL, ?)"
    )
    .bind(&title)
    .bind(priority)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, Todo>(
        "SELECT * FROM todos ORDER BY id DESC LIMIT 1"
    )
    .fetch_one(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn toggle_todo(
    app: tauri::AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
    pet_refetch: bool,
) -> Result<(), String> {
    use tauri::Emitter;
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();

    sqlx::query(
        "UPDATE todos SET
            is_done = CASE WHEN is_done = 0 THEN 1 ELSE 0 END,
            done_at = CASE WHEN is_done = 0 THEN ? ELSE NULL END
         WHERE id = ?"
    )
    .bind(&now)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    if pet_refetch {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let last_date: Option<(Option<String>,)> =
            sqlx::query_as("SELECT last_todo_date FROM pet WHERE id = 1")
                .fetch_optional(pool)
                .await
                .map_err(|e| e.to_string())?;

        let last_todo_date = last_date.and_then(|(d,)| d);
        if last_todo_date.as_deref() != Some(today.as_str()) {
            sqlx::query(
                "UPDATE pet SET
                    patience = MIN(patience + 1, 100),
                    last_todo_date = ?
                 WHERE id = 1"
            )
            .bind(&today)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;

            app.emit("pet:updated", ()).map_err(|e: tauri::Error| e.to_string())?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn update_todo(
    db: tauri::State<'_, AppDb>,
    id: i64,
    priority: String,
) -> Result<(), String> {
    let pool = &db.0;
    let priority = if priority == "high" { "high" } else { "normal" };
    sqlx::query("UPDATE todos SET priority = ? WHERE id = ?")
        .bind(priority)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn delete_todo(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query("DELETE FROM todos WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
