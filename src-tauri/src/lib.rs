#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn context_carries_the_app_identity() {
        let context: tauri::Context<tauri::Wry> = tauri::generate_context!();
        let config = context.config();
        assert_eq!(config.identifier, "dev.apiarchaeologist.app");
        assert_eq!(config.product_name.as_deref(), Some("API Archaeologist"));
    }
}
