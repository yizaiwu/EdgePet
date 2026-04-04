use crate::AppDb;

#[tauri::command]
pub async fn get_setting(
    db: tauri::State<'_, AppDb>,
    key: String,
) -> Result<Option<String>, String> {
    let pool = &db.0;
    let row: Option<(String,)> =
        sqlx::query_as("SELECT value FROM settings WHERE key = ?")
            .bind(key)
            .fetch_optional(pool)
            .await
            .map_err(|e| e.to_string())?;
    Ok(row.map(|(v,)| v))
}

#[tauri::command]
pub async fn set_setting(
    db: tauri::State<'_, AppDb>,
    key: String,
    value: String,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query(
        "INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}
