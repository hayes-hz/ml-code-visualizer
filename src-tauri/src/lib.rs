use std::fs;
use std::path::PathBuf;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager};

/// Export trace JSON directly into the user's Downloads directory.
#[tauri::command]
fn export_trace_to_downloads(filename: String, content: String) -> Result<String, String> {
    let downloads_dir: PathBuf = dirs::download_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Unable to resolve Downloads directory".to_string())?;

    let safe_name = filename
        .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
    let target_path = downloads_dir.join(safe_name);

    fs::write(&target_path, content).map_err(|e| format!("Failed to write trace file: {e}"))?;
    Ok(target_path.to_string_lossy().to_string())
}

fn build_app_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let export_item = MenuItem::with_id(
        app,
        "export-trace",
        "Export trace.json",
        true,
        Some("CmdOrCtrl+E"),
    )?;
    let reset_item = MenuItem::with_id(
        app,
        "reset-progress",
        "Reset Progress",
        true,
        None::<&str>,
    )?;
    let cmd_palette_item = MenuItem::with_id(
        app,
        "command-palette",
        "Command Palette",
        true,
        Some("CmdOrCtrl+K"),
    )?;

    let file_menu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &export_item,
            &reset_item,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("Quit"))?,
        ],
    )?;

    let view_menu = Submenu::with_items(
        app,
        "View",
        true,
        &[&cmd_palette_item],
    )?;

    Menu::with_items(app, &[&file_menu, &view_menu])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(|app| {
            let menu = build_app_menu(app.handle())?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let id = event.id().as_ref();
                match id {
                    "export-trace" => {
                        let _ = app_handle.emit("menu-action", "export-trace");
                    }
                    "reset-progress" => {
                        let _ = app_handle.emit("menu-action", "reset-progress");
                    }
                    "command-palette" => {
                        let _ = app_handle.emit("menu-action", "command-palette");
                    }
                    _ => {}
                }
            });

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![export_trace_to_downloads])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
