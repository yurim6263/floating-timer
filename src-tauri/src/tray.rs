//! 작업 표시줄의 숨겨진 아이콘 영역(트레이)에 두는 아이콘과 메뉴.

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

const ID: &str = "main-tray";

#[derive(serde::Deserialize)]
pub struct Labels {
    show: String,
    goals: String,
    settings: String,
    quit: String,
}

impl Default for Labels {
    fn default() -> Self {
        Self {
            show: "타이머 보이기".into(),
            goals: "오늘 목표".into(),
            settings: "설정".into(),
            quit: "앱 끄기".into(),
        }
    }
}

fn menu(app: &AppHandle, labels: &Labels) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    Menu::with_items(
        app,
        &[
            &item("show", &labels.show)?,
            &item("goals", &labels.goals)?,
            &item("settings", &labels.settings)?,
            &item("quit", &labels.quit)?,
        ],
    )
}

/// 숨겨 둔 타이머를 다시 보인다. 쓰던 창의 포커스는 가져오지 않는다.
pub fn reveal(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else { return };
    if let Ok(mut placement) = app.state::<crate::Shared>().lock() {
        placement.hidden = false;
        // 숨긴 사이에 모니터 구성이 바뀌었을 수 있다.
        let _ = crate::apply(&window, &placement);
    }
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_always_on_top(true);
}

/// 트레이를 누르거나 앱을 다시 실행했을 때
pub fn show_timer(app: &AppHandle) {
    reveal(app);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_focus();
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let mut builder = TrayIconBuilder::with_id(ID)
        .tooltip("Floating Timer")
        .menu(&menu(app, &Labels::default())?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_timer(app),
            // 저장과 창 열기는 타이머 화면이 맡는다.
            item => {
                let _ = app.emit_to("main", "ft:tray", item);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_timer(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

#[tauri::command]
pub fn set_tray(app: AppHandle, labels: Labels) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(ID) {
        let menu = menu(&app, &labels).map_err(|e| e.to_string())?;
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}
