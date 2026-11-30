//! M1 native shell.
//!
//! Responsibilities kept in Rust (everything else lives in the frontend):
//! - transparent, always-on-top, frameless pet window (see tauri.conf.json)
//! - system tray with Show / Hide / Quit, left-click toggles the pet
//! - global shortcut Ctrl+Shift+Space to summon / hide the pet
//! - closing the window hides to tray instead of quitting (a pet must
//!   stay resident for reminders to fire)
//!
//! M2 adds db.rs (SQLite) and reminder.rs (timer + notifications) here.
//!
//! Fix note (2026-11-30): the global-shortcut plugin must be registered
//! exactly ONCE, on the Builder, with its handler attached there.
//! Registering it a second time inside `setup` (the first scaffold did
//! this) makes Tauri panic at startup with:
//!   Failed to setup app: failed to initialize plugin `global-shortcut`

mod db;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

/// One file dropped onto the pet window, normalized for the frontend.
/// Text-like files (.txt/.md/.ics) are read as text; images are read as
/// a data URL so the frontend can hand them to the vision model; the
/// Rust side never calls a model itself.
#[derive(serde::Serialize)]
pub struct DroppedFile {
    name: String,
    kind: String, // "text" | "ics" | "image" | "unsupported"
    text: Option<String>,
    data_url: Option<String>,
    error: Option<String>,
}

#[tauri::command]
fn read_dropped_files(paths: Vec<String>) -> Vec<DroppedFile> {
    use base64::Engine;
    paths
        .iter()
        .map(|path| {
            let name = std::path::Path::new(path)
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.clone());
            let ext = std::path::Path::new(path)
                .extension()
                .map(|e| e.to_string_lossy().to_lowercase())
                .unwrap_or_default();
            let fail = |e: String| DroppedFile {
                name: name.clone(),
                kind: "unsupported".into(),
                text: None,
                data_url: None,
                error: Some(e),
            };
            match ext.as_str() {
                "txt" | "md" => match std::fs::read_to_string(path) {
                    Ok(text) => DroppedFile { name, kind: "text".into(), text: Some(text), data_url: None, error: None },
                    Err(e) => fail(e.to_string()),
                },
                "ics" => match std::fs::read_to_string(path) {
                    Ok(text) => DroppedFile { name, kind: "ics".into(), text: Some(text), data_url: None, error: None },
                    Err(e) => fail(e.to_string()),
                },
                "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" => {
                    let mime = if ext == "jpg" { "image/jpeg".to_string() } else { format!("image/{ext}") };
                    match std::fs::read(path) {
                        Ok(bytes) => {
                            let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                            DroppedFile { name, kind: "image".into(), text: None, data_url: Some(format!("data:{mime};base64,{b64}")), error: None }
                        }
                        Err(e) => fail(e.to_string()),
                    }
                }
                _ => DroppedFile {
                    name,
                    kind: "unsupported".into(),
                    text: None,
                    data_url: None,
                    error: Some(format!("暂不支持 .{ext} 文件")),
                },
            }
        })
        .collect()
}

fn toggle_main(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    let shortcut_plugin = {
        use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};
        let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, sc, event| {
                if sc == &shortcut && event.state() == ShortcutState::Pressed {
                    toggle_main(app);
                }
            })
            .build()
    };

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ));

    #[cfg(desktop)]
    let builder = builder.plugin(shortcut_plugin);

    builder
        .invoke_handler(tauri::generate_handler![
            read_dropped_files,
            db::db_load_tasks,
            db::db_replace_all
        ])
        .setup(|app| {
            // --- SQLite: tasks persist in <app data dir>/pet.db --------------
            let data_dir = app.path().app_data_dir()?;
            app.manage(db::init(data_dir)?);

            // --- system tray -------------------------------------------------
            let show = MenuItem::with_id(app, "show", "显示桌宠", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "隐藏桌宠", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;

            let mut tray = TrayIconBuilder::new()
                .tooltip("桌宠日程助手")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "hide" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // --- register the global shortcut (plugin already added above) ---
            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};
                let shortcut =
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
                let _ = app.global_shortcut().register(shortcut);
            }
            Ok(())
        })
        // Close = hide to tray, so reminders keep running in the background.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
