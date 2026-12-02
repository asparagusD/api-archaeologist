// The main window's WebView2 environment (ADR-0040, THREAT_MODEL T18). Tauri lets the shell pass
// its own environment, so the shell creates one with custom crash reporting switched on: then
// "Windows won't send crash data to Microsoft endpoint" (WebView2 reference,
// ICoreWebView2EnvironmentOptions3), whatever the OS consent says. WebView2 still writes minidumps
// to its failure report folder, and a renderer dump can hold parts of the open capture, so the
// shell deletes the minidumps under that folder when the app starts (the guarantee) and, best
// effort, when it exits (WebView2 processes may still hold a file then).
use std::path::Path;

/// wry 0.57's default browser arguments (`create_environment`): passing our own environment
/// replaces wry's, so these stay: no mini menu, no PDF mini menu, no SmartScreen lookups.
pub const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

/// How deep under the report folder minidumps are looked for (`reports/`, `attachments/<id>/`).
const MAX_DEPTH: usize = 3;

/// Deletes every `*.dmp` file under `folder` (up to `MAX_DEPTH` levels, links not followed) and
/// returns how many went. Nothing is touched unless `folder` lies inside `data_dir`, the app's
/// own WebView2 data folder, and other files (Crashpad's settings, metadata) stay. A missing
/// folder, or a dump still held open, counts as nothing deleted.
pub fn clear_reports(folder: &Path, data_dir: &Path) -> usize {
    if folder == data_dir || !folder.starts_with(data_dir) {
        return 0;
    }
    fn walk(dir: &Path, depth: usize) -> usize {
        let Ok(entries) = std::fs::read_dir(dir) else {
            return 0;
        };
        let mut deleted = 0;
        for entry in entries.filter_map(Result::ok) {
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            let path = entry.path();
            if kind.is_dir() && depth < MAX_DEPTH {
                deleted += walk(&path, depth + 1);
            } else if kind.is_file()
                && path
                    .extension()
                    .is_some_and(|e| e.eq_ignore_ascii_case("dmp"))
                && std::fs::remove_file(&path).is_ok()
            {
                deleted += 1;
            }
        }
        deleted
    }
    walk(folder, 1)
}

#[cfg(windows)]
pub use windows_impl::{create, report_folder};

#[cfg(windows)]
mod windows_impl {
    use super::BROWSER_ARGS;
    use std::path::{Path, PathBuf};
    use std::sync::mpsc;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        CreateCoreWebView2EnvironmentWithOptions, ICoreWebView2Environment,
        ICoreWebView2Environment11, ICoreWebView2EnvironmentOptions,
    };
    use webview2_com::{
        CoreWebView2EnvironmentOptions, CreateCoreWebView2EnvironmentCompletedHandler, take_pwstr,
        wait_with_pump,
    };
    use windows_core::{HSTRING, Interface, PCWSTR, PWSTR};

    /// The environment options: wry's browser arguments and custom crash reporting.
    pub fn options() -> CoreWebView2EnvironmentOptions {
        let options = CoreWebView2EnvironmentOptions::default();
        // SAFETY: plain setters on a Rust-owned options object; no WebView2 call is made.
        unsafe {
            options.set_additional_browser_arguments(BROWSER_ARGS.to_string());
            options.set_is_custom_crash_reporting_enabled(true);
        }
        options
    }

    /// Creates the environment for `data_dir` (the folder Tauri itself would use), pumping
    /// messages until WebView2 answers, as wry does for its own environment.
    pub fn create(data_dir: &Path) -> windows_core::Result<ICoreWebView2Environment> {
        // WebView2 needs COM on this (the UI) thread, and Tauri's setup hook runs before wry
        // initialises it for its own windows. Same call as wry: apartment-threaded, the result
        // ignored (S_FALSE when already initialised); never uninitialised, as in wry.
        // SAFETY: called on the UI thread with a null reserved pointer, as the API requires.
        let _ = unsafe { CoInitializeEx(core::ptr::null(), COINIT_APARTMENTTHREADED) };
        let (tx, rx) = mpsc::channel();
        let folder = HSTRING::from(data_dir.as_os_str());
        let handler = CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(
            move |error_code, environment| {
                let result = error_code.and_then(|()| {
                    environment.ok_or_else(|| windows_core::Error::from_hresult(E_POINTER))
                });
                tx.send(result)
                    .map_err(|_| windows_core::Error::from_hresult(E_UNEXPECTED))
            },
        ));
        // SAFETY: every argument outlives the call; the handler owns its sender.
        unsafe {
            CreateCoreWebView2EnvironmentWithOptions(
                PCWSTR::null(),
                &folder,
                &ICoreWebView2EnvironmentOptions::from(options()),
                &handler,
            )?;
        }
        wait_with_pump(rx).map_err(|_| windows_core::Error::from_hresult(E_UNEXPECTED))?
    }

    /// WebView2's failure report folder, where it writes minidumps; None on a runtime without
    /// ICoreWebView2Environment11.
    pub fn report_folder(env: &ICoreWebView2Environment) -> Option<PathBuf> {
        let env11 = env.cast::<ICoreWebView2Environment11>().ok()?;
        let mut path = PWSTR::null();
        // SAFETY: WebView2 allocates the string; take_pwstr copies and frees it.
        unsafe { env11.FailureReportFolderPath(&mut path) }.ok()?;
        let path = take_pwstr(path);
        (!path.is_empty()).then(|| PathBuf::from(path))
    }

    windows_core::link!("ole32.dll" "system" fn CoInitializeEx(reserved: *const core::ffi::c_void, coinit: u32) -> windows_core::HRESULT);
    const COINIT_APARTMENTTHREADED: u32 = 0x2;
    const E_POINTER: windows_core::HRESULT = windows_core::HRESULT(0x8000_4003_u32 as i32);
    const E_UNEXPECTED: windows_core::HRESULT = windows_core::HRESULT(0x8000_FFFF_u32 as i32);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_wrys_default_browser_arguments() {
        assert_eq!(
            BROWSER_ARGS,
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection"
        );
    }

    /// A Crashpad-shaped folder inside a fresh data folder: (data_dir, crashpad).
    fn layout(name: &str) -> (std::path::PathBuf, std::path::PathBuf) {
        let data = std::env::temp_dir().join(format!("aa-{name}-{}", std::process::id()));
        let crashpad = data.join("EBWebView").join("Crashpad");
        std::fs::create_dir_all(crashpad.join("reports")).unwrap();
        std::fs::create_dir_all(crashpad.join("attachments").join("id")).unwrap();
        std::fs::write(crashpad.join("settings.dat"), b"s").unwrap();
        std::fs::write(crashpad.join("metadata"), b"m").unwrap();
        std::fs::write(crashpad.join("reports").join("a.dmp"), b"x").unwrap();
        std::fs::write(crashpad.join("reports").join("B.DMP"), b"y").unwrap();
        std::fs::write(crashpad.join("attachments").join("id").join("c.dmp"), b"z").unwrap();
        (data, crashpad)
    }

    #[test]
    fn deletes_every_minidump_below_the_folder_and_nothing_else() {
        let (data, crashpad) = layout("dumps");
        assert_eq!(clear_reports(&crashpad, &data), 3);
        assert!(!crashpad.join("reports").join("a.dmp").exists());
        assert!(crashpad.join("settings.dat").exists() && crashpad.join("metadata").exists());
        assert!(crashpad.join("reports").is_dir());
        std::fs::remove_dir_all(&data).unwrap();
    }

    #[test]
    fn touches_nothing_outside_the_data_folder_or_the_data_folder_itself() {
        let (data, crashpad) = layout("guard");
        let elsewhere = std::env::temp_dir().join("aa-elsewhere");
        assert_eq!(clear_reports(&crashpad, &elsewhere), 0);
        assert_eq!(clear_reports(&data, &data), 0);
        assert!(crashpad.join("reports").join("a.dmp").exists());
        std::fs::remove_dir_all(&data).unwrap();
    }

    #[test]
    fn a_missing_folder_clears_nothing() {
        let data = Path::new("Z:/does/not/exist");
        assert_eq!(clear_reports(&data.join("EBWebView/Crashpad"), data), 0);
    }

    #[cfg(windows)]
    #[test]
    fn options_switch_custom_crash_reporting_on_and_keep_the_arguments() {
        let options = windows_impl::options();
        // SAFETY: getters on the Rust-owned options object.
        unsafe {
            assert!(options.is_custom_crash_reporting_enabled());
            assert_eq!(options.additional_browser_arguments(), BROWSER_ARGS);
        }
    }
}
