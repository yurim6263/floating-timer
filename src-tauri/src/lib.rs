mod place;
mod tray;

use std::{fs, path::PathBuf, sync::Mutex};

use place::{Area, Edge};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, State, WebviewWindow};

/// 타이머 창이 붙어 있는 위치. 저장하지 않으므로 켤 때마다 상단 중앙에서 시작한다.
struct Placement {
    edge: Edge,
    along: f64,
    /// 붙어 있는 모니터의 왼쪽 위 좌표. 없으면 주 모니터.
    monitor: Option<(i32, i32)>,
    /// 타이머의 크기(논리 픽셀)
    size: (f64, f64),
    /// 목표·설정 창의 높이(논리 픽셀)
    panel_height: f64,
    /// × 로 숨긴 상태. 크기를 다시 맞춰도 창이 튀어나오지 않게 한다.
    hidden: bool,
}

impl Default for Placement {
    fn default() -> Self {
        Self { edge: Edge::Top, along: 0.5, monitor: None, size: (160.0, 40.0), panel_height: 520.0, hidden: false }
    }
}

type Shared = Mutex<Placement>;

fn text<E: std::fmt::Display>(error: E) -> String {
    error.to_string()
}

fn monitor_at(app: &AppHandle, origin: Option<(i32, i32)>) -> Result<Monitor, String> {
    if let Some((x, y)) = origin {
        let found = app
            .available_monitors()
            .map_err(text)?
            .into_iter()
            .find(|m| m.position().x == x && m.position().y == y);
        if let Some(monitor) = found {
            return Ok(monitor);
        }
    }
    app.primary_monitor()
        .map_err(text)?
        .ok_or_else(|| "no monitor".to_string())
}

fn work_area(monitor: &Monitor) -> Area {
    let area = monitor.work_area();
    Area {
        x: area.position.x,
        y: area.position.y,
        width: area.size.width as i32,
        height: area.size.height as i32,
    }
}

fn apply(window: &WebviewWindow, placement: &Placement) -> Result<(), String> {
    let monitor = monitor_at(window.app_handle(), placement.monitor)?;
    let scale = monitor.scale_factor();
    let (width, height) = placement.size;
    let (x, y) = place::origin(
        work_area(&monitor),
        placement.edge,
        placement.along,
        (width * scale).round() as i32,
        (height * scale).round() as i32,
    );
    window.set_size(LogicalSize::new(width, height)).map_err(text)?;
    window.set_position(PhysicalPosition::new(x, y)).map_err(text)?;
    Ok(())
}

/// 타이머 크기가 바뀔 때(목표 줄, 버튼 펼침) 창 크기와 위치를 다시 맞춘다.
#[tauri::command]
fn fit_widget(window: WebviewWindow, state: State<Shared>, width: f64, height: f64) -> Result<Edge, String> {
    let mut placement = state.lock().map_err(text)?;
    placement.size = (width, height);
    apply(&window, &placement)?;
    if !placement.hidden {
        window.show().map_err(text)?;
    }
    Ok(placement.edge)
}

/// 끌고 있는 마우스 위치에서 가장 가까운 가장자리로 옮긴다.
#[tauri::command]
fn drag_widget(window: WebviewWindow, state: State<Shared>) -> Result<Edge, String> {
    let app = window.app_handle();
    let cursor = app.cursor_position().map_err(text)?;
    let monitor = app
        .available_monitors()
        .map_err(text)?
        .into_iter()
        .find(|m| {
            let (p, s) = (m.position(), m.size());
            cursor.x >= p.x as f64
                && cursor.x < p.x as f64 + s.width as f64
                && cursor.y >= p.y as f64
                && cursor.y < p.y as f64 + s.height as f64
        });
    let mut placement = state.lock().map_err(text)?;
    let monitor = match monitor {
        Some(found) => found,
        None => monitor_at(app, placement.monitor)?,
    };
    let (edge, along) = place::nearest(work_area(&monitor), cursor.x, cursor.y);
    placement.edge = edge;
    placement.along = along;
    placement.monitor = Some((monitor.position().x, monitor.position().y));
    apply(&window, &placement)?;
    Ok(edge)
}

fn panel(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window("panel").ok_or_else(|| "no panel".to_string())
}

const PANEL_WIDTH: f64 = 480.0;

/// 목표·설정 창을 타이머가 있는 모니터 가운데에 연다.
#[tauri::command]
fn show_panel(app: AppHandle, state: State<Shared>) -> Result<(), String> {
    let (origin, height) = {
        let placement = state.lock().map_err(text)?;
        (placement.monitor, placement.panel_height)
    };
    let window = panel(&app)?;
    let monitor = monitor_at(&app, origin)?;
    let area = work_area(&monitor);
    let scale = monitor.scale_factor();
    let x = area.x + (area.width - (PANEL_WIDTH * scale) as i32) / 2;
    let y = area.y + (area.height - (height * scale) as i32) / 2;
    window.set_position(PhysicalPosition::new(x, y)).map_err(text)?;
    window.show().map_err(text)?;
    window.set_focus().map_err(text)
}

#[tauri::command]
fn hide_panel(app: AppHandle) -> Result<(), String> {
    panel(&app)?.hide().map_err(text)
}

#[tauri::command]
fn fit_panel(app: AppHandle, state: State<Shared>, height: f64) -> Result<(), String> {
    let height = height.clamp(120.0, 720.0);
    state.lock().map_err(text)?.panel_height = height;
    panel(&app)?
        .set_size(LogicalSize::new(PANEL_WIDTH, height))
        .map_err(text)
}

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(text)?.join("data.json"))
}

#[tauri::command]
fn load_data(app: AppHandle) -> Result<Option<String>, String> {
    match fs::read_to_string(data_file(&app)?) {
        Ok(data) => Ok(Some(data)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(text(error)),
    }
}

/// 저장 중에 꺼져도 파일이 깨지지 않게 임시 파일을 만든 뒤 바꿔치기한다.
#[tauri::command]
fn save_data(app: AppHandle, data: String) -> Result<(), String> {
    let file = data_file(&app)?;
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir).map_err(text)?;
    }
    let temp = file.with_extension("json.tmp");
    fs::write(&temp, data).map_err(text)?;
    fs::rename(&temp, &file).map_err(text)
}

#[tauri::command]
fn hide_timer(window: WebviewWindow, state: State<Shared>) -> Result<(), String> {
    state.lock().map_err(text)?.hidden = true;
    panel(window.app_handle())?.hide().map_err(text)?;
    window.hide().map_err(text)
}

#[tauri::command]
fn reveal_timer(app: AppHandle) {
    tray::reveal(&app);
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 두 번 실행하면 기록이 서로 덮어써지므로 하나만 켠다.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_timer(app);
        }))
        .setup(|app| {
            tray::create(app.handle())?;
            // 창을 숨기면 화면 쪽 타이머가 느려질 수 있어 여기서도 박자를 보낸다.
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_millis(500));
                let _ = handle.emit_to("main", "ft:beat", ());
            });
            Ok(())
        })
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![
            fit_widget, drag_widget, show_panel, hide_panel, fit_panel, load_data, save_data,
            hide_timer, reveal_timer, quit, tray::set_tray
        ])
        .run(tauri::generate_context!())
        .expect("error while running Floating Timer");
}
