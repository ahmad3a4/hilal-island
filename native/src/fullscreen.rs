//! Is a fullscreen app in front of the main screen right now?
//!
//! Windows' own answer (SHQueryUserNotificationState) keeps saying "fullscreen game" for as long as
//! a game is running, even after you Alt+Tab away from it, so we look at the window that is
//! actually in front instead: borderless and covering the whole primary monitor.
use crate::util::{send, Ticker};
use crate::{json, win};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONULL, MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::UI::Shell::SHQueryUserNotificationState;
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetShellWindow, GetWindowLongW, GetWindowRect, IsIconic, IsWindowVisible, IsZoomed, GWL_STYLE, WS_CAPTION,
};

/// "Presentation mode", which you switch on yourself in Windows.
const PRESENTING: i32 = 4;

pub fn start() {
    let mut last: Option<(bool, u32)> = None;
    let ticker = Ticker::start(300, 700, move |_| {
        let state = unsafe { SHQueryUserNotificationState() }.map_or(0, |s| s.0);
        let window = unsafe { GetForegroundWindow() };
        let on = covers_main_screen(window) || state == PRESENTING;
        let pid = win::pid_of(window);
        // Report changes, and also a different app taking over while still fullscreen.
        if last.is_some_and(|(was, app)| was == on && (!on || app == pid)) {
            return;
        }
        last = Some((on, pid));
        send(format!(
            r#"{{"type":"fullscreen","value":{on},"state":{state},"window":{},"app":{}}}"#,
            json::string(&describe(window)),
            app(window, pid)
        ));
    });
    std::mem::forget(ticker); // for as long as Hilal runs
}

/// The app in front, for play time: its exe, full path, window title and product name.
fn app(window: HWND, pid: u32) -> String {
    let path = win::path_of(pid);
    let about = if path.is_empty() { Default::default() } else { win::about(&path) };
    let product = if about.product.is_empty() { about.description } else { about.product };
    format!(
        r#"{{"pid":{pid},"exe":{},"path":{},"title":{},"product":{}}}"#,
        json::string(win::stem(&path)),
        json::string(&path),
        json::string(&win::title(window)),
        json::string(&product)
    )
}

/// For Hilal's activity log: which window was in front when this changed.
fn describe(window: HWND) -> String {
    if window.is_invalid() {
        return "none".into();
    }
    let exe = win::name_of(win::pid_of(window)).unwrap_or_else(|| "?".into());
    let mut r = RECT::default();
    let _ = unsafe { GetWindowRect(window, &mut r) };
    let minimized = if unsafe { IsIconic(window) }.as_bool() { " minimized" } else { "" };
    format!("{exe} ({}) {},{} {}x{}{minimized}", win::class(window), r.left, r.top, r.right - r.left, r.bottom - r.top)
}

fn covers_main_screen(window: HWND) -> bool {
    unsafe {
        if window.is_invalid() || window == GetShellWindow() || !IsWindowVisible(window).as_bool() || IsIconic(window).as_bool() {
            return false;
        }
        if matches!(win::class(window).as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
            return false;
        }
        let mut cloaked = 0i32;
        if DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut cloaked).cast(), 4).is_ok() && cloaked != 0 {
            return false;
        }
        // A maximized window with a title bar is just a big window, not fullscreen.
        if IsZoomed(window).as_bool() && GetWindowLongW(window, GWL_STYLE) as u32 & WS_CAPTION.0 == WS_CAPTION.0 {
            return false;
        }
        // Fullscreen on another monitor doesn't cover the island, which lives on the main one.
        let monitor = MonitorFromWindow(window, MONITOR_DEFAULTTONULL);
        if monitor.is_invalid() || monitor != MonitorFromPoint(POINT::default(), MONITOR_DEFAULTTOPRIMARY) {
            return false;
        }
        let mut info = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        let mut r = RECT::default();
        if !GetMonitorInfoW(monitor, &mut info).as_bool() || GetWindowRect(window, &mut r).is_err() {
            return false;
        }
        let m = info.rcMonitor;
        r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom
    }
}
