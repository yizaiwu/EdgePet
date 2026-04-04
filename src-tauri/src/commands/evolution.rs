use crate::AppDb;
use serde_json::json;
use tauri::{AppHandle, Emitter};

/// 進化門檻（累計總值）：(required_days, required_chat)
const THRESHOLDS: [(i64, i64); 4] = [
    (7, 20),    // 普通 → 非凡
    (20, 60),   // 非凡 → 稀有
    (45, 120),  // 稀有 → 史詩
    (90, 200),  // 史詩 → 傳說
];

fn calc_evo_progress(rarity: i64, journal_days: i64, chat_count: i64) -> i64 {
    if rarity >= 4 {
        return 100;
    }
    let (req_days, req_chat) = THRESHOLDS[rarity as usize];
    let day_pct = (journal_days as f64 / req_days as f64).min(1.0);
    let chat_pct = (chat_count as f64 / req_chat as f64).min(1.0);
    ((day_pct * 50.0) + (chat_pct * 50.0)).floor() as i64
}

#[tauri::command]
pub async fn check_evolution(
    app: AppHandle,
    db: tauri::State<'_, AppDb>,
) -> Result<serde_json::Value, String> {
    let pool = &db.0;

    // 取 pet
    let (rarity, level, journal_days, chat_count): (i64, i64, i64, i64) = sqlx::query_as(
        "SELECT rarity, level, journal_days, chat_count FROM pet WHERE id = 1",
    )
    .fetch_one(pool)
    .await
    .map_err(|e| e.to_string())?;

    // 傳說 = 最高等，不進化
    if rarity >= 4 {
        return Ok(json!({ "evolved": false, "reason": "maxLevel" }));
    }

    let (req_days, req_chat) = THRESHOLDS[rarity as usize];

    // 未達門檻
    if journal_days < req_days || chat_count < req_chat {
        let needs_days = (req_days - journal_days).max(0);
        let needs_chat = (req_chat - chat_count).max(0);
        return Ok(json!({
            "evolved": false,
            "reason": "notReady",
            "needs_days": needs_days,
            "needs_chat": needs_chat
        }));
    }

    // 進化！
    let new_rarity = rarity + 1;
    let new_level = level + 1;
    let new_evo = calc_evo_progress(new_rarity, journal_days, chat_count);

    sqlx::query("UPDATE pet SET rarity = ?, level = ?, evo_progress = ? WHERE id = 1")
        .bind(new_rarity)
        .bind(new_level)
        .bind(new_evo)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    app.emit("pet:updated", ())
        .map_err(|e: tauri::Error| e.to_string())?;

    Ok(json!({
        "evolved": true,
        "new_rarity": new_rarity,
        "new_level": new_level,
        "evo_progress": new_evo
    }))
}
