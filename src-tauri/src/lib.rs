use tauri::{Emitter, Manager};
use tauri::tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState};
use tauri::menu::{Menu, MenuItem};

mod commands;

pub struct AppDb(pub sqlx::SqlitePool);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .setup(|app| {
            let app_handle = app.handle().clone();

            let data_dir = std::env::current_exe()
                .expect("無法取得 exe 路徑")
                .parent()
                .expect("無法取得 exe 所在目錄")
                .join("data");
            std::fs::create_dir_all(&data_dir)
                .expect("無法建立 data 目錄");
            std::fs::create_dir_all(data_dir.join("journals")).ok();
            std::fs::create_dir_all(data_dir.join("crm")).ok();

            // 同步初始化 DB（block_on 內部使用 block_in_place 安全呼叫）
            tauri::async_runtime::block_on(async move {
                use sqlx::sqlite::SqliteConnectOptions;

                let db_path = data_dir.join("edgepet.db");
                let options = SqliteConnectOptions::new()
                    .filename(&db_path)
                    .create_if_missing(true);

                let pool = sqlx::SqlitePool::connect_with(options)
                    .await
                    .expect("無法連線至 SQLite 資料庫");

                // 執行 migrations：逐一執行各 SQL 陳述句
                let migration_sql = include_str!("../migrations/001_initial.sql");
                for stmt in migration_sql.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        sqlx::query(stmt)
                            .execute(&pool)
                            .await
                            .expect("Migration 執行失敗");
                    }
                }

                // Migration v2
                let migration_sql_2 = include_str!("../migrations/002_add_todos.sql");
                for stmt in migration_sql_2.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        let _ = sqlx::query(stmt).execute(&pool).await;
                    }
                }

                // Migration v3
                let migration_sql_3 = include_str!("../migrations/003_add_cron_tasks.sql");
                for stmt in migration_sql_3.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        let _ = sqlx::query(stmt).execute(&pool).await;
                    }
                }

                // Migration v4
                let migration_sql_4 = include_str!("../migrations/004_add_notes.sql");
                for stmt in migration_sql_4.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        let _ = sqlx::query(stmt).execute(&pool).await;
                    }
                }

                // Migration v5
                let migration_sql_5 = include_str!("../migrations/005_add_crm.sql");
                for stmt in migration_sql_5.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        let _ = sqlx::query(stmt).execute(&pool).await;
                    }
                }

                // Migration v6
                let migration_sql_6 = include_str!("../migrations/006_add_reminders.sql");
                for stmt in migration_sql_6.split(';') {
                    let stmt = stmt.trim();
                    if !stmt.is_empty() {
                        let _ = sqlx::query(stmt).execute(&pool).await;
                    }
                }

                // 確保 pet 表所有 ALTER TABLE 欄位存在
                // 防止舊 DB 缺欄位導致 sqlx 準備陳述快取錯位 panic（row.rs index out of bounds）
                for col_sql in &[
                    "ALTER TABLE pet ADD COLUMN last_todo_date TEXT",
                    "ALTER TABLE pet ADD COLUMN last_note_date TEXT",
                    "ALTER TABLE pet ADD COLUMN last_crm_date TEXT",
                ] {
                    let _ = sqlx::query(col_sql).execute(&pool).await;
                }

                app_handle.manage(AppDb(pool));
                app_handle
                    .emit("app:ready", ())
                    .expect("無法發送 app:ready 事件");
            });

            // ── Tray Icon 設定 ──────────────────────────────────────────
            let show_item = MenuItem::with_id(app, "show", "顯示 EdgePet", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "結束", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let tray_icon = app.default_window_icon().cloned();

            let mut tray_builder = TrayIconBuilder::new().menu(&menu);
            if let Some(icon) = tray_icon {
                tray_builder = tray_builder.icon(icon);
            }
            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::pet::get_pet,
            commands::pet::update_pet,
            commands::pet::hatch_pet,
            commands::journal::get_journals,
            commands::journal::get_journal,
            commands::journal::save_journal,
            commands::journal::delete_journal,
            commands::chat::get_chat_messages,
            commands::chat::add_chat_message,
            commands::chat::clear_chat_messages,
            commands::settings::get_setting,
            commands::settings::set_setting,
            commands::heartbeat::run_heartbeat,
            commands::evolution::check_evolution,
            commands::todos::get_todos,
            commands::todos::create_todo,
            commands::todos::toggle_todo,
            commands::todos::update_todo,
            commands::todos::delete_todo,
            commands::cron::get_cron_tasks,
            commands::cron::create_cron_task,
            commands::cron::toggle_cron_task,
            commands::cron::delete_cron_task,
            commands::cron::get_task_logs,
            commands::cron::run_cron_task,
            commands::notes::get_notes,
            commands::notes::get_note,
            commands::notes::create_note,
            commands::notes::save_note,
            commands::notes::delete_note,
            commands::notes::get_backlinks,
            commands::notes::set_notes_folder,
            commands::crm::get_contacts,
            commands::crm::create_contact,
            commands::crm::update_contact,
            commands::crm::delete_contact,
            commands::crm::get_interactions,
            commands::crm::create_interaction,
            commands::crm::delete_interaction,
            commands::reminders::get_reminders,
            commands::reminders::create_reminder,
            commands::reminders::update_reminder,
            commands::reminders::delete_reminder,
            commands::reminders::check_due_reminders,
            commands::reminders::dismiss_reminder,
            commands::reminders::snooze_reminder,
        ])
        .run(tauri::generate_context!())
        .expect("Tauri 應用程式執行失敗");
}
