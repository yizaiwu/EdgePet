use crate::AppDb;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct NoteSummary {
    pub id: i64,
    pub title: String,
    pub tags: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct NoteDetail {
    pub id: i64,
    pub title: String,
    pub content: String,
    pub tags: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BacklinkItem {
    pub source_type: String,
    pub source_id: i64,
    pub source_title: String,
    pub target_ref: String,
    pub context: String,
}

fn sanitize_filename(title: &str, id: i64) -> String {
    let safe: String = title
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '-' })
        .collect::<String>()
        .replace(' ', "-");
    format!("{}_{}.md", safe, id)
}

async fn get_notes_dir(pool: &sqlx::SqlitePool, _app: &AppHandle) -> std::path::PathBuf {
    let result: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'notes_folder' LIMIT 1"
    )
    .fetch_optional(pool)
    .await
    .ok()
    .flatten();

    let folder = result.map(|(v,)| v).unwrap_or_default();
    if !folder.is_empty() {
        std::path::PathBuf::from(folder)
    } else {
        // 可攜版預設：exe 同層 data/notes/
        std::env::current_exe()
            .unwrap_or_default()
            .parent()
            .unwrap_or(std::path::Path::new("."))
            .join("data")
            .join("notes")
    }
}

fn parse_wiki_links(content: &str) -> Vec<String> {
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

fn parse_tags(content: &str) -> String {
    let mut tags: Vec<String> = Vec::new();
    for part in content.split_whitespace() {
        if let Some(tag) = part.strip_prefix('#') {
            let clean: String = tag.chars()
                .filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
                .collect();
            if !clean.is_empty() && !tags.contains(&clean) {
                tags.push(clean);
            }
        }
    }
    serde_json::to_string(&tags).unwrap_or_else(|_| "[]".to_string())
}

fn extract_context(content: &str, target_ref: &str) -> String {
    let pattern = format!("[[{}]]", target_ref);
    if let Some(pos) = content.find(&pattern) {
        let start = pos.saturating_sub(30);
        let end = std::cmp::min(content.len(), pos + pattern.len() + 30);
        // 確保從 UTF-8 字元邊界開始
        let start = content
            .char_indices()
            .map(|(i, _)| i)
            .rev()
            .find(|&i| i <= start)
            .unwrap_or(0);
        let end = content
            .char_indices()
            .map(|(i, _)| i)
            .find(|&i| i >= end)
            .unwrap_or(content.len());
        let ctx = content[start..end].trim();
        if start > 0 { format!("…{}", ctx) } else { ctx.to_string() }
    } else {
        String::new()
    }
}

pub async fn update_note_links(
    pool: &sqlx::SqlitePool,
    source_type: &str,
    source_id: i64,
    content: &str,
) -> Result<(), String> {
    sqlx::query("DELETE FROM note_links WHERE source_type = ? AND source_id = ?")
        .bind(source_type)
        .bind(source_id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    let refs = parse_wiki_links(content);
    for target_ref in refs {
        let is_date = target_ref.len() == 10
            && target_ref.chars().nth(4) == Some('-')
            && target_ref.chars().nth(7) == Some('-');

        let target = if is_date {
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
                 VALUES (?, ?, ?, ?, ?)"
            )
            .bind(source_type)
            .bind(source_id)
            .bind(target_type)
            .bind(target_id)
            .bind(&target_ref)
            .execute(pool)
            .await;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn get_notes(db: tauri::State<'_, AppDb>) -> Result<Vec<NoteSummary>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, NoteSummary>(
        "SELECT id, title, tags, content, updated_at FROM notes ORDER BY updated_at DESC"
    )
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_note(db: tauri::State<'_, AppDb>, id: i64) -> Result<Option<NoteDetail>, String> {
    let pool = &db.0;
    sqlx::query_as::<_, NoteDetail>("SELECT * FROM notes WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_note(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    title: String,
    content: String,
) -> Result<NoteDetail, String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();
    let tags = parse_tags(&content);

    let existing: Option<(i64,)> = sqlx::query_as(
        "SELECT id FROM notes WHERE title = ? LIMIT 1"
    )
    .bind(&title)
    .fetch_optional(pool)
    .await
    .map_err(|e| e.to_string())?;
    if existing.is_some() {
        return Err("標題已存在".to_string());
    }

    sqlx::query(
        "INSERT INTO notes (title, content, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(&title)
    .bind(&content)
    .bind(&tags)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    let note: NoteDetail = sqlx::query_as("SELECT * FROM notes WHERE title = ? LIMIT 1")
        .bind(&title)
        .fetch_one(pool)
        .await
        .map_err(|e| e.to_string())?;

    update_note_links(pool, "note", note.id, &content).await?;

    // insight +1（當日首次）
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let last_note_date: Option<(Option<String>,)> = sqlx::query_as(
        "SELECT last_note_date FROM pet WHERE id = 1"
    )
    .fetch_optional(pool)
    .await
    .ok()
    .flatten();
    let already_today = last_note_date
        .and_then(|(d,)| d)
        .map(|d| d == today)
        .unwrap_or(false);
    if !already_today {
        let _ = sqlx::query(
            "UPDATE pet SET insight = MIN(insight + 1, 100), last_note_date = ? WHERE id = 1"
        )
        .bind(&today)
        .execute(pool)
        .await;
        let _ = app.emit("pet:updated", ());
    }

    // 備份 .md
    let dir = get_notes_dir(pool, &app).await;
    let _ = std::fs::create_dir_all(&dir);
    let filename = sanitize_filename(&note.title, note.id);
    let _ = std::fs::write(dir.join(filename), &content);

    Ok(note)
}

#[tauri::command]
pub async fn save_note(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
    title: String,
    content: String,
) -> Result<(), String> {
    let pool = &db.0;
    let now = chrono::Utc::now().to_rfc3339();
    let tags = parse_tags(&content);

    let old: Option<NoteDetail> = sqlx::query_as("SELECT * FROM notes WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())?;

    if let Some(ref old_note) = old {
        if old_note.title != title {
            let conflict: Option<(i64,)> = sqlx::query_as(
                "SELECT id FROM notes WHERE title = ? AND id != ? LIMIT 1"
            )
            .bind(&title)
            .bind(id)
            .fetch_optional(pool)
            .await
            .map_err(|e| e.to_string())?;
            if conflict.is_some() {
                return Err("標題已存在".to_string());
            }
        }
    }

    sqlx::query(
        "UPDATE notes SET title = ?, content = ?, tags = ?, updated_at = ? WHERE id = ?"
    )
    .bind(&title)
    .bind(&content)
    .bind(&tags)
    .bind(&now)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    update_note_links(pool, "note", id, &content).await?;

    // insight +1（當日首次）
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let last_note_date: Option<(Option<String>,)> = sqlx::query_as(
        "SELECT last_note_date FROM pet WHERE id = 1"
    )
    .fetch_optional(pool)
    .await
    .ok()
    .flatten();
    let already_today = last_note_date
        .and_then(|(d,)| d)
        .map(|d| d == today)
        .unwrap_or(false);
    if !already_today {
        let _ = sqlx::query(
            "UPDATE pet SET insight = MIN(insight + 1, 100), last_note_date = ? WHERE id = 1"
        )
        .bind(&today)
        .execute(pool)
        .await;
        let _ = app.emit("pet:updated", ());
    }

    // 備份 .md（處理 rename）
    let dir = get_notes_dir(pool, &app).await;
    let _ = std::fs::create_dir_all(&dir);

    if let Some(old_note) = old {
        if old_note.title != title {
            let old_filename = sanitize_filename(&old_note.title, id);
            let new_filename = sanitize_filename(&title, id);
            let _ = std::fs::rename(dir.join(&old_filename), dir.join(&new_filename));
        }
    }

    let filename = sanitize_filename(&title, id);
    let _ = std::fs::write(dir.join(filename), &content);

    Ok(())
}

#[tauri::command]
pub async fn delete_note(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
    id: i64,
) -> Result<(), String> {
    let pool = &db.0;

    let old: Option<NoteDetail> = sqlx::query_as("SELECT * FROM notes WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())?;

    sqlx::query(
        "DELETE FROM note_links WHERE (source_type = 'note' AND source_id = ?) OR (target_type = 'note' AND target_id = ?)"
    )
    .bind(id)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query("DELETE FROM notes WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    if let Some(old_note) = old {
        let dir = get_notes_dir(pool, &app).await;
        let filename = sanitize_filename(&old_note.title, id);
        let _ = std::fs::remove_file(dir.join(filename));
    }

    Ok(())
}

#[tauri::command]
pub async fn get_backlinks(
    db: tauri::State<'_, AppDb>,
    target_type: String,
    target_id: i64,
) -> Result<Vec<BacklinkItem>, String> {
    let pool = &db.0;

    let rows: Vec<(String, i64, String)> = sqlx::query_as(
        "SELECT nl.source_type, nl.source_id, nl.target_ref
         FROM note_links nl
         WHERE nl.target_type = ? AND nl.target_id = ?"
    )
    .bind(&target_type)
    .bind(target_id)
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for (source_type, source_id, target_ref) in rows {
        let (source_title, content) = if source_type == "note" {
            let r: Option<(String, String)> = sqlx::query_as(
                "SELECT title, content FROM notes WHERE id = ?"
            )
            .bind(source_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();
            r.unwrap_or_default()
        } else {
            let r: Option<(String, String)> = sqlx::query_as(
                "SELECT date, content FROM journals WHERE id = ?"
            )
            .bind(source_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();
            r.unwrap_or_default()
        };

        let context = extract_context(&content, &target_ref);
        result.push(BacklinkItem {
            source_type,
            source_id,
            source_title,
            target_ref,
            context,
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn set_notes_folder(
    db: tauri::State<'_, AppDb>,
    path: String,
) -> Result<(), String> {
    let pool = &db.0;
    sqlx::query(
        "INSERT INTO settings (key, value) VALUES ('notes_folder', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .bind(&path)
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}
