//! The island never steals focus, except while you type in one of its text boxes. We remember
//! which window you were using and hand focus back afterwards.
use crate::util::send;
use std::sync::atomic::{AtomicPtr, Ordering::Relaxed};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsWindow, SetForegroundWindow};

static SAVED: AtomicPtr<std::ffi::c_void> = AtomicPtr::new(std::ptr::null_mut());

pub fn save() {
    let window = unsafe { GetForegroundWindow() };
    SAVED.store(window.0, Relaxed);
    send(format!(r#"{{"type":"fg","saved":{}}}"#, !window.is_invalid()));
}

pub fn restore() {
    let window = HWND(SAVED.swap(std::ptr::null_mut(), Relaxed));
    unsafe {
        if !window.is_invalid() && IsWindow(Some(window)).as_bool() {
            let _ = SetForegroundWindow(window);
        }
    }
}
