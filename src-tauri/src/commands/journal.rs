use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct JournalEntry {
    pub id: i64,
    pub date: String,
    pub content: String,
    pub created_at: String,
    pub updated_at: String,
}

#[tauri::command]
pub async fn get_journals(db: tauri::State<'_, AppDb>) -> Result<Vec<JournalEntry>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, JournalEntry>("SELECT * FROM journals ORDER BY date DESC")
        .fetch_all(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_journal(
    db: tauri::State<'_, AppDb>,
    date: String,
) -> Result<Option<JournalEntry>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, JournalEntry>("SELECT * FROM journals WHERE date = ?")
        .bind(date)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn save_journal(
    db: tauri::State<'_, AppDb>,
    date: String,
    content: String,
) -> Result<JournalEntry, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO journals (date, content, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
             content    = excluded.content,
             updated_at = excluded.updated_at",
    )
    .bind(&date)
    .bind(&content)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, JournalEntry>("SELECT * FROM journals WHERE date = ?")
        .bind(date)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_journal(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query("DELETE FROM journals WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
