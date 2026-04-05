use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct Pet {
    pub id: i64,
    pub name: String,
    pub species: String,
    pub rarity: i64,
    pub level: i64,
    pub humor: i64,
    pub creativity: i64,
    pub precision: i64,
    pub insight: i64,
    pub patience: i64,
    pub evo_progress: i64,
    pub chat_count: i64,
    pub journal_days: i64,
    pub last_journal_date: Option<String>,
    #[sqlx(default)]
    pub last_todo_date: Option<String>,
    #[sqlx(default)]
    pub last_note_date: Option<String>,
    #[sqlx(default)]
    pub last_crm_date: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct PetUpdates {
    pub name: Option<String>,
    pub rarity: Option<i64>,
    pub level: Option<i64>,
    pub humor: Option<i64>,
    pub creativity: Option<i64>,
    pub precision: Option<i64>,
    pub insight: Option<i64>,
    pub patience: Option<i64>,
    pub evo_progress: Option<i64>,
    pub chat_count: Option<i64>,
    pub journal_days: Option<i64>,
    pub last_journal_date: Option<String>,
}

#[tauri::command]
pub async fn get_pet(db: tauri::State<'_, AppDb>) -> Result<Option<Pet>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, Pet>("SELECT * FROM pet WHERE id = 1")
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_pet(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    updates: PetUpdates,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query(
        "UPDATE pet SET
            name              = COALESCE(?, name),
            rarity            = COALESCE(?, rarity),
            level             = COALESCE(?, level),
            humor             = COALESCE(?, humor),
            creativity        = COALESCE(?, creativity),
            precision         = COALESCE(?, precision),
            insight           = COALESCE(?, insight),
            patience          = COALESCE(?, patience),
            evo_progress      = COALESCE(?, evo_progress),
            chat_count        = COALESCE(?, chat_count),
            journal_days      = COALESCE(?, journal_days),
            last_journal_date = COALESCE(?, last_journal_date)
        WHERE id = 1",
    )
    .bind(updates.name)
    .bind(updates.rarity)
    .bind(updates.level)
    .bind(updates.humor)
    .bind(updates.creativity)
    .bind(updates.precision)
    .bind(updates.insight)
    .bind(updates.patience)
    .bind(updates.evo_progress)
    .bind(updates.chat_count)
    .bind(updates.journal_days)
    .bind(updates.last_journal_date)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    app.emit("pet:updated", ()).map_err(|e: tauri::Error| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn hatch_pet(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    name: String,
    species: String,
    rarity: i64,
) -> Result<Pet, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT OR REPLACE INTO pet
            (id, name, species, rarity, level, humor, creativity, precision,
             insight, patience, evo_progress, chat_count, journal_days,
             last_journal_date, created_at)
         VALUES (1, ?, ?, ?, 1, 10, 10, 10, 10, 10, 0, 0, 0, NULL, ?)",
    )
    .bind(&name)
    .bind(&species)
    .bind(rarity)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    let pet = sqlx::query_as::<_, Pet>("SELECT * FROM pet WHERE id = 1")
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())?;

    app.emit("pet:updated", ()).map_err(|e: tauri::Error| e.to_string())?;
    Ok(pet)
}
