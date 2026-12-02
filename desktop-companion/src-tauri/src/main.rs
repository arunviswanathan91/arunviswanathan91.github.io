// Focus companion: one frameless, transparent, always-on-top window with no taskbar button. The
// page inside (dashboard-app/src/companion) draws the marker, moves and sizes the window, and talks
// to the open workspace. The tray icon is the way to show it, sign out or quit.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};
use std::path::PathBuf;
use tauri_plugin_opener::OpenerExt;

const WORKSPACE: &str = "https://arunviswanathan91.github.io/dashboard/#/tools/focus";
const WORKSPACE_MARK: &str = "arunviswanathan91.github.io/dashboard";

/// The shortcut Edge or Chrome made when the workspace was installed as an app. Its arguments hold
/// `--app-id=` and the workspace address (stored as UTF-16 text inside the .lnk file).
fn installed_app_shortcut() -> Option<PathBuf> {
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from)?;
    let programs = appdata.join("Microsoft").join("Windows").join("Start Menu").join("Programs");
    let mut dirs = vec![programs.clone()];
    if let Ok(entries) = std::fs::read_dir(&programs) {
        dirs.extend(entries.flatten().map(|e| e.path()).filter(|p| p.is_dir()));
    }
    if let Some(home) = std::env::var_os("USERPROFILE") {
        dirs.push(PathBuf::from(home).join("Desktop"));
    }
    let wide = |t: &str| t.encode_utf16().flat_map(|u| u.to_le_bytes()).collect::<Vec<u8>>();
    let (mark, app_id, startup) = (wide(WORKSPACE_MARK), wide("--app-id="), wide("--app-run-on-os-login"));
    let has = |hay: &[u8], needle: &[u8]| hay.windows(needle.len()).any(|w| w == needle);
    let mut found: Option<PathBuf> = None;
    for dir in dirs {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for path in entries.flatten().map(|e| e.path()) {
            if path.extension().and_then(|x| x.to_str()) != Some("lnk") { continue }
            let Ok(bytes) = std::fs::read(&path) else { continue };
            if !(has(&bytes, &mark) && has(&bytes, &app_id)) { continue }
            // Prefer the ordinary launcher over the "start at sign-in" one.
            if !has(&bytes, &startup) { return Some(path) }
            found.get_or_insert(path);
        }
    }
    found
}

fn open_workspace_with(app: &tauri::AppHandle) {
    match installed_app_shortcut() {
        Some(lnk) => { let _ = app.opener().open_path(lnk.to_string_lossy(), None::<&str>); }
        None => { let _ = app.opener().open_url(WORKSPACE, None::<&str>); }
    }
}

/// Opens the installed workspace app (or the website when it is not installed).
#[tauri::command]
fn open_workspace(app: tauri::AppHandle) {
    open_workspace_with(&app);
}


fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![open_workspace])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show the marker", true, None::<&str>)?;
            let open = MenuItem::with_id(app, "open", "Open the workspace", true, None::<&str>)?;
            let sign_out = MenuItem::with_id(app, "sign-out", "Sign out", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &open, &sign_out, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("app icon").clone())
                .tooltip("Focus companion")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "open" => open_workspace_with(app),
                    "sign-out" => {
                        let _ = app.emit("companion://sign-out", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Focus companion could not start");
}
