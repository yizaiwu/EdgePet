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

fn parse_wiki_links_j(content: &str) -> Vec<String> {
    let mut refs = Vec::new();
    let mut rest = content;
    while let Some(start) = rest.find("[[") {
        let after_open = &rest[start + 2..];
        if let Some(end) = after_open.find("]]") {
            let inner = &after_open[..end];
            if !inner.is_empty() {
                refs.push(inner.to_string());
            }
            rest = &after_open[end + 2..];
        } else {
            break;
        }
    }
    refs
}

async fn update_journal_links(pool: &sqlx::SqlitePool, journal_id: i64, content: &str) {
    let _ = sqlx::query("DELETE FROM note_links WHERE source_type = 'journal' AND source_id = ?")
        .bind(journal_id)
        .execute(pool)
        .await;

    let refs = parse_wiki_links_j(content);
    for target_ref in refs {
        let is_date = target_ref.len() == 10
            && target_ref.chars().nth(4) == Some('-')
            && target_ref.chars().nth(7) == Some('-');

        let target: Option<(&str, i64)> = if is_date {
            let row: Option<(i64,)> = sqlx::query_as(
                "SELECT id FROM journals WHERE date = ? LIMIT 1"
            )
            .bind(&target_ref)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();
            row.map(|(id,)| ("journal", id))
        } else {
            let row: Option<(i64,)> = sqlx::query_as(
                "SELECT id FROM notes WHERE title = ? LIMIT 1"
            )
            .bind(&target_ref)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();
            row.map(|(id,)| ("note", id))
        };

        if let Some((target_type, target_id)) = target {
            let _ = sqlx::query(
                "INSERT OR IGNORE INTO note_links
                 (source_type, source_id, target_type, target_id, target_ref)
                 VALUES ('journal', ?, ?, ?, ?)"
            )
            .bind(journal_id)
            .bind(target_type)
            .bind(target_id)
            .bind(&target_ref)
            .execute(pool)
            .await;
        }
    }
}

fn get_journals_dir() -> std::path::PathBuf {
    std::env::current_exe()
        .unwrap_or_default()
        .parent()
        .unwrap_or(std::path::Path::new("."))
        .join("data")
        .join("journals")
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

    let journal = sqlx::query_as::<_, JournalEntry>("SELECT * FROM journals WHERE date = ?")
        .bind(&date)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())?;

    update_journal_links(pool, journal.id, &journal.content).await;

    // .md 備份
    let journals_dir = get_journals_dir();
    let _ = std::fs::create_dir_all(&journals_dir);
    let md_content = format!("# {}\n\n{}", date, content);
    let _ = std::fs::write(journals_dir.join(format!("{}.md", date)), md_content);

    Ok(journal)
}

#[tauri::command]
pub async fn delete_journal(
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;

    // 先取得 date 以備删除對應 .md 備份
    let date: Option<(String,)> = sqlx::query_as("SELECT date FROM journals WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())?;

    sqlx::query("DELETE FROM journals WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    // 删除對應 .md 備份
    if let Some((d,)) = date {
        let _ = std::fs::remove_file(get_journals_dir().join(format!("{}.md", d)));
    }

    Ok(())
}
