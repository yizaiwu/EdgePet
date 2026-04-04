use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use tauri::Emitter;

// ── 資料結構 ──────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct Contact {
    pub id: i64,
    pub name: String,
    pub company: String,
    pub role: String,
    pub email: String,
    pub phone: String,
    pub notes: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct Interaction {
    pub id: i64,
    pub contact_id: i64,
    pub interaction_type: String,
    pub summary: String,
    pub happened_at: String,
    pub follow_up_date: Option<String>,
    pub created_at: String,
}

// ── Contacts ──────────────────────────────────────────────────

#[tauri::command]
pub async fn get_contacts(db: tauri::State<'_, AppDb>) -> Result<Vec<Contact>, String> {
    sqlx::query_as::<_, Contact>(
        "SELECT * FROM contacts ORDER BY updated_at DESC"
    )
    .fetch_all(&db.0)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_contact(
    db: tauri::State<'_, AppDb>,
    name: String,
    company: String,
    role: String,
    email: String,
    phone: String,
    notes: String,
) -> Result<Contact, String> {
    let now = chrono::Utc::now().to_rfc3339();
    sqlx::query(
        "INSERT INTO contacts (name, company, role, email, phone, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&name).bind(&company).bind(&role).bind(&email).bind(&phone).bind(&notes)
    .bind(&now).bind(&now)
    .execute(&db.0)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query_as::<_, Contact>("SELECT * FROM contacts ORDER BY id DESC LIMIT 1")
        .fetch_one(&db.0)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_contact(
    db: tauri::State<'_, AppDb>,
    id: i64,
    name: String,
    company: String,
    role: String,
    email: String,
    phone: String,
    notes: String,
) -> Result<(), String> {
    let now = chrono::Utc::now().to_rfc3339();
    sqlx::query(
        "UPDATE contacts SET name=?, company=?, role=?, email=?, phone=?, notes=?, updated_at=?
         WHERE id=?"
    )
    .bind(&name).bind(&company).bind(&role).bind(&email).bind(&phone).bind(&notes)
    .bind(&now).bind(id)
    .execute(&db.0)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn delete_contact(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    sqlx::query("DELETE FROM interactions WHERE contact_id = ?")
        .bind(id)
        .execute(&db.0)
        .await
        .map_err(|e| e.to_string())?;

    sqlx::query("DELETE FROM contacts WHERE id = ?")
        .bind(id)
        .execute(&db.0)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ── Interactions ──────────────────────────────────────────────

#[tauri::command]
pub async fn get_interactions(
    db: tauri::State<'_, AppDb>,
    contact_id: i64,
) -> Result<Vec<Interaction>, String> {
    sqlx::query_as::<_, Interaction>(
        "SELECT id, contact_id, type AS interaction_type, summary, happened_at, follow_up_date, created_at
         FROM interactions WHERE contact_id = ? ORDER BY happened_at DESC"
    )
    .bind(contact_id)
    .fetch_all(&db.0)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_interaction(
    app: tauri::AppHandle,
    db: tauri::State<'_, AppDb>,
    contact_id: i64,
    interaction_type: String,
    summary: String,
    happened_at: String,
    follow_up_date: Option<String>,
) -> Result<Interaction, String> {
    let now = chrono::Utc::now().to_rfc3339();
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();

    sqlx::query(
        "INSERT INTO interactions (contact_id, type, summary, happened_at, follow_up_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(contact_id)
    .bind(&interaction_type)
    .bind(&summary)
    .bind(&happened_at)
    .bind(&follow_up_date)
    .bind(&now)
    .execute(&db.0)
    .await
    .map_err(|e| e.to_string())?;

    let interaction = sqlx::query_as::<_, Interaction>(
        "SELECT id, contact_id, type AS interaction_type, summary, happened_at, follow_up_date, created_at
         FROM interactions ORDER BY id DESC LIMIT 1"
    )
    .fetch_one(&db.0)
    .await
    .map_err(|e| e.to_string())?;

    // follow_up_date 非空 → 自動建立 todo
    if let Some(ref date) = follow_up_date {
        if !date.is_empty() {
            let contact_name: Option<(String,)> =
                sqlx::query_as("SELECT name FROM contacts WHERE id = ?")
                    .bind(contact_id)
                    .fetch_optional(&db.0)
                    .await
                    .map_err(|e| e.to_string())?;

            if let Some((name,)) = contact_name {
                let todo_title = format!("跟進：{}", name);
                sqlx::query(
                    "INSERT INTO todos (title, is_done, priority, done_at, created_at)
                     VALUES (?, 0, 'normal', NULL, ?)"
                )
                .bind(&todo_title)
                .bind(&now)
                .execute(&db.0)
                .await
                .map_err(|e| e.to_string())?;
            }
        }
    }

    // last_crm_date ≠ today → creativity +1
    let last_date: Option<(Option<String>,)> =
        sqlx::query_as("SELECT last_crm_date FROM pet WHERE id = 1")
            .fetch_optional(&db.0)
            .await
            .map_err(|e| e.to_string())?;

    let last_crm_date = last_date.and_then(|(d,)| d);
    if last_crm_date.as_deref() != Some(today.as_str()) {
        sqlx::query(
            "UPDATE pet SET creativity = MIN(creativity + 1, 100), last_crm_date = ? WHERE id = 1"
        )
        .bind(&today)
        .execute(&db.0)
        .await
        .map_err(|e| e.to_string())?;

        app.emit("pet:updated", ()).map_err(|e: tauri::Error| e.to_string())?;
    }

    Ok(interaction)
}

#[tauri::command]
pub async fn delete_interaction(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    sqlx::query("DELETE FROM interactions WHERE id = ?")
        .bind(id)
        .execute(&db.0)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
