// The desktop shell. Its one command, `save_export` (ADR-0002), opens the native save dialog and
// writes one export file to the path the user chose, in one call: the path never reaches the
// webview, nothing becomes writable after the call, and every write needs a fresh dialog. The
// native dialog asks before replacing an existing file. Errors are fixed, value-free codes.
// The main window is built here, in setup, so that on Windows it gets the shell's own WebView2
// environment, which keeps crash reports away from Microsoft (ADR-0040, webview_env.rs).
use tauri_plugin_dialog::DialogExt;

/// The dialog filter for an app-chosen export file name, or None when the name is not one the
/// engine makes (lower-case a-z, 0-9, `-` and single dots, at most 100 characters; T8).
fn filter_for(name: &str) -> Option<(&'static str, &'static str)> {
    let portable = (2..=100).contains(&name.len())
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.')
        && name.starts_with(|c: char| c.is_ascii_alphanumeric())
        && name.ends_with(|c: char| c.is_ascii_alphanumeric())
        && !name.contains("..");
    if !portable {
        return None;
    }
    if name.ends_with(".openapi.json") {
        Some(("OpenAPI JSON", "json"))
    } else if name.ends_with(".openapi.yaml") {
        Some(("OpenAPI YAML", "yaml"))
    } else if name.ends_with(".md") {
        Some(("Markdown", "md"))
    } else {
        None
    }
}

#[tauri::command]
async fn save_export(
    app: tauri::AppHandle,
    window: tauri::Window,
    name: String,
    contents: String,
) -> Result<String, String> {
    let (label, extension) = filter_for(&name).ok_or("invalid-name")?;
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_file_name(&name)
        .add_filter(label, &[extension])
        .blocking_save_file();
    let Some(picked) = picked else {
        return Ok("cancelled".into());
    };
    let path = picked.into_path().map_err(|_| "invalid-path")?;
    std::fs::write(&path, contents.as_bytes()).map_err(|_| "write-error")?;
    Ok("saved".into())
}

mod webview_env;

/// WebView2's failure report folder and the data folder it must lie in, so minidumps can be
/// cleared again, best effort, when the app exits (ADR-0040).
struct ReportFolder(std::path::PathBuf, std::path::PathBuf);

/// Builds the main window from its `tauri.conf.json` entry (`create: false`). On Windows it gets
/// the shell's own WebView2 environment, with crash reporting kept away from Microsoft, and the
/// failure report folder is emptied first (ADR-0040, THREAT_MODEL T18).
fn open_main_window(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "main")
        .cloned()
        .ok_or("tauri.conf.json has no main window")?;
    let builder = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;
    #[cfg(windows)]
    let builder = {
        use tauri::Manager;
        let data_dir = app.path().app_local_data_dir()?;
        std::fs::create_dir_all(&data_dir)?;
        let environment = webview_env::create(&data_dir)?;
        if let Some(folder) = webview_env::report_folder(&environment) {
            webview_env::clear_reports(&folder, &data_dir);
            app.manage(ReportFolder(folder, data_dir.clone()));
        }
        builder.with_environment(environment)
    };
    builder.build()?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_export])
        .setup(open_main_window)
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                use tauri::Manager;
                if let Some(folder) = app.try_state::<ReportFolder>() {
                    webview_env::clear_reports(&folder.0, &folder.1);
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::filter_for;

    #[test]
    fn context_carries_the_app_identity() {
        let context: tauri::Context<tauri::Wry> = tauri::generate_context!();
        let config = context.config();
        assert_eq!(config.identifier, "dev.apiarchaeologist.app");
        assert_eq!(config.product_name.as_deref(), Some("API Archaeologist"));
    }

    #[test]
    fn filters_follow_the_export_suffix() {
        assert_eq!(
            filter_for("api.example.test.openapi.json"),
            Some(("OpenAPI JSON", "json"))
        );
        assert_eq!(filter_for("a.openapi.yaml"), Some(("OpenAPI YAML", "yaml")));
        assert_eq!(filter_for("http-a-8080.md"), Some(("Markdown", "md")));
    }

    #[test]
    fn refuses_names_the_engine_never_makes() {
        for name in [
            "../a.md", "a/b.md", r"a\b.md", "A.md", "a..b.md", ".md", "a.md.", "a.exe", "a.txt",
            "con .md", "",
        ] {
            assert_eq!(filter_for(name), None, "{name}");
        }
        assert_eq!(filter_for(&format!("{}.md", "a".repeat(98))), None);
    }
}
