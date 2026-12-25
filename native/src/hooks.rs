//! The volume keys and the scroll wheel, while the island wants them.
//!
//! Volume keys: while the island is on screen they are handled here, so it can show its own
//! volume pop-up instead of the Windows one. When it's hidden (in a game, say) the hook is
//! removed, so no key press goes through Hilal.
//!
//! Scroll wheel: scrolling over the closed island changes the volume (Shift: brightness). Hilal
//! turns this on only while the pointer is over the island, and the app underneath doesn't scroll.
use crate::util::{describe, log, spawn};
use crate::{brightness, sound};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering::Relaxed};
use std::sync::mpsc::{channel, Sender};
use std::sync::OnceLock;
use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VIRTUAL_KEY, VK_CONTROL, VK_SHIFT, VK_VOLUME_DOWN, VK_VOLUME_MUTE, VK_VOLUME_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetMessageW, PeekMessageW, PostThreadMessageW, SetWindowsHookExW, UnhookWindowsHookEx, HHOOK, HOOKPROC, KBDLLHOOKSTRUCT, MSG,
    MSLLHOOKSTRUCT, PM_NOREMOVE, WH_KEYBOARD_LL, WH_MOUSE_LL, WINDOWS_HOOK_ID, WM_APP, WM_KEYDOWN, WM_MOUSEHWHEEL, WM_MOUSEWHEEL, WM_SYSKEYDOWN,
};

static KEYS: AtomicBool = AtomicBool::new(false);
static WHEEL: AtomicBool = AtomicBool::new(false);
/// The island in screen pixels: left, top, right, bottom.
static ZONE: [AtomicI32; 4] = [const { AtomicI32::new(0) }; 4];
/// Part of a wheel notch that has been turned so far.
static TURNED: AtomicI32 = AtomicI32::new(0);

const SYNC: u32 = WM_APP + 1;

pub fn volume_keys(on: bool) {
    KEYS.store(on, Relaxed);
    sync(on);
}

/// "off", or the island's rectangle in screen pixels: x, y, width, height
pub fn wheel_zone(p: &[&str]) -> Result<(), std::num::ParseIntError> {
    let on = p.len() >= 4 && p[0] != "off";
    if on {
        let n = p[..4].iter().map(|v| v.parse()).collect::<Result<Vec<i32>, _>>()?;
        for (side, v) in ZONE.iter().zip([n[0], n[1], n[0].saturating_add(n[2]), n[1].saturating_add(n[3])]) {
            side.store(v, Relaxed);
        }
        TURNED.store(0, Relaxed);
    }
    WHEEL.store(on, Relaxed);
    sync(on);
    Ok(())
}

/// Tells the hook thread to look at what is wanted. It is started the first time something is.
fn sync(wanted: bool) {
    static THREAD: OnceLock<u32> = OnceLock::new();
    if !wanted && THREAD.get().is_none() {
        return;
    }
    let id = *THREAD.get_or_init(|| {
        let (ready, started) = channel();
        spawn(move || hook_thread(&ready));
        started.recv().unwrap_or(0)
    });
    let _ = unsafe { PostThreadMessageW(id, SYNC, WPARAM(0), LPARAM(0)) };
}

/// A hook has to be installed and removed by the thread that reads its messages.
fn hook_thread(ready: &Sender<u32>) {
    let mut msg = MSG::default();
    let (mut keys, mut wheel) = (None, None);
    unsafe {
        let _ = PeekMessageW(&mut msg, None, 0, 0, PM_NOREMOVE); // creates this thread's message queue
        let _ = ready.send(GetCurrentThreadId());
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            if msg.message == SYNC {
                install(&mut keys, KEYS.load(Relaxed), WH_KEYBOARD_LL, Some(on_key), "volume keys");
                install(&mut wheel, WHEEL.load(Relaxed), WH_MOUSE_LL, Some(on_mouse), "scroll wheel");
            }
        }
    }
}

unsafe fn install(hook: &mut Option<HHOOK>, wanted: bool, kind: WINDOWS_HOOK_ID, proc: HOOKPROC, name: &str) {
    if wanted && hook.is_none() {
        let module = GetModuleHandleW(None).ok().map(Into::into);
        match SetWindowsHookExW(kind, proc, module, 0) {
            Ok(h) => *hook = Some(h),
            Err(e) => log(format!("{name}: hook failed {}", describe(&e))),
        }
    } else if !wanted {
        if let Some(h) = hook.take() {
            let _ = UnhookWindowsHookEx(h);
        }
    }
}

enum Job {
    Volume(i32, &'static str),
    Brightness(i32),
}

/// Hooks must answer at once, so the work is done one after the other on a thread of its own.
fn later(job: Job) {
    static WORKER: OnceLock<Sender<Job>> = OnceLock::new();
    let worker = WORKER.get_or_init(|| {
        let (tx, rx) = channel();
        spawn(move || {
            for job in rx {
                match job {
                    Job::Volume(dir, source) => sound::step(dir, source),
                    Job::Brightness(dir) => brightness::step(dir),
                }
            }
        });
        tx
    });
    let _ = worker.send(job);
}

unsafe extern "system" fn on_key(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && KEYS.load(Relaxed) {
        let dir = match VIRTUAL_KEY((*(lparam.0 as *const KBDLLHOOKSTRUCT)).vkCode as u16) {
            VK_VOLUME_UP => Some(1),
            VK_VOLUME_DOWN => Some(-1),
            VK_VOLUME_MUTE => Some(0),
            _ => None,
        };
        if let Some(dir) = dir {
            if matches!(wparam.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN) {
                later(Job::Volume(dir, "key"));
            }
            return LRESULT(1); // handled here, so Windows doesn't show its own pop-up
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

unsafe extern "system" fn on_mouse(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && WHEEL.load(Relaxed) && matches!(wparam.0 as u32, WM_MOUSEWHEEL | WM_MOUSEHWHEEL) {
        let m = &*(lparam.0 as *const MSLLHOOKSTRUCT);
        let [left, top, right, bottom] = [0, 1, 2, 3].map(|i| ZONE[i].load(Relaxed));
        if (left..right).contains(&m.pt.x) && (top..bottom).contains(&m.pt.y) {
            // One step per wheel notch (120); touchpads send many small turns, so add them up.
            let turned = TURNED.load(Relaxed) + i32::from((m.mouseData >> 16) as i16);
            TURNED.store(turned % 120, Relaxed);
            let down = |key: VIRTUAL_KEY| GetAsyncKeyState(i32::from(key.0)) < 0;
            let for_brightness = down(VK_SHIFT) || down(VK_CONTROL);
            let dir = turned.signum();
            for _ in 0..(turned / 120).abs() {
                later(if for_brightness { Job::Brightness(dir) } else { Job::Volume(dir, "wheel") });
            }
            return LRESULT(1); // used here; the app under the island doesn't scroll
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::WM_MOUSEMOVE;

    // Nothing here changes the real volume: the sound part isn't started.

    #[test]
    fn only_volume_keys_are_taken() {
        let press = |key: VIRTUAL_KEY| {
            let k = KBDLLHOOKSTRUCT { vkCode: key.0.into(), ..Default::default() };
            unsafe { on_key(0, WPARAM(WM_KEYDOWN as usize), LPARAM(&raw const k as isize)) }.0
        };
        assert_eq!(press(VK_VOLUME_UP), 0);
        KEYS.store(true, Relaxed);
        assert_eq!([VK_VOLUME_UP, VK_VOLUME_DOWN, VK_VOLUME_MUTE].map(press), [1, 1, 1]);
        assert_eq!(press(VK_SHIFT), 0);
        KEYS.store(false, Relaxed);
    }

    #[test]
    fn wheel_only_over_the_island() {
        let turn = |x, y, by: i16, message: u32| {
            let m = MSLLHOOKSTRUCT { pt: POINT { x, y }, mouseData: u32::from(by as u16) << 16, ..Default::default() };
            unsafe { on_mouse(0, WPARAM(message as usize), LPARAM(&raw const m as isize)) }.0
        };
        for (side, v) in ZONE.iter().zip([-100, 0, 200, 40]) {
            side.store(v, Relaxed);
        }
        WHEEL.store(true, Relaxed);
        assert_eq!(turn(-100, 0, 40, WM_MOUSEWHEEL), 1);
        assert_eq!(turn(199, 39, 40, WM_MOUSEWHEEL), 1);
        assert_eq!(TURNED.load(Relaxed), 80); // not a full notch yet
        assert_eq!(turn(0, 10, -120, WM_MOUSEWHEEL), 1);
        assert_eq!(TURNED.load(Relaxed), -40);
        assert_eq!(turn(200, 10, 120, WM_MOUSEWHEEL), 0);
        assert_eq!(turn(0, 40, 120, WM_MOUSEWHEEL), 0);
        assert_eq!(turn(0, 10, 0, WM_MOUSEMOVE), 0);
        assert_eq!(TURNED.load(Relaxed), -40);
        assert!(wheel_zone(&["1", "x", "3", "4"]).is_err());
        assert!(wheel_zone(&["off"]).is_ok());
        assert_eq!(turn(0, 10, 120, WM_MOUSEWHEEL), 0);
    }
}
