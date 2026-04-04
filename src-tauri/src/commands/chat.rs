use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ChatMessage {
    pub id: i64,
    pub role: String,
    pub content: String,
    pub created_at: String,
}

#[tauri::command]
pub async fn get_chat_messages(
    db: tauri::State<'_, AppDb>,
) -> Result<Vec<ChatMessage>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, ChatMessage>(
        "SELECT * FROM chat_messages ORDER BY created_at ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn add_chat_message(
    db: tauri::State<'_, AppDb>,
    role: String,
    content: String,
) -> Result<ChatMessage, String> {
    if role != "user" && role != "assistant" {
        return Err("role 必須是 'user' 或 'assistant'".to_string());
    }
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();

    let id = sqlx::query(
        "INSERT INTO chat_messages (role, content, created_at) VALUES (?, ?, ?)",
    )
    .bind(&role)
    .bind(&content)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?
    .last_insert_rowid();

    sqlx::query_as::<_, ChatMessage>("SELECT * FROM chat_messages WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn clear_chat_messages(db: tauri::State<'_, AppDb>) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query("DELETE FROM chat_messages")
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
