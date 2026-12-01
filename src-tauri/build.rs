// The app's own commands are listed here, so each needs a permission granted in a capability
// (AppManifest::commands, tauri.app/security/capabilities): `save_export` becomes
// `allow-save-export`, and no other app command can be called from the webview.
fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["save_export"])),
    )
    .expect("tauri build");
}
