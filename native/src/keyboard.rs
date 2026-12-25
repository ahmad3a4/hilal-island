//! The typing language of the window you're in (Alt+Shift, Win+Space) and Caps Lock. Only your own
//! switches are reported: a different language that comes with switching windows is not.
use crate::util::{lock, send, Ticker};
use crate::{json, win};
use std::sync::Mutex;
use windows::core::PCWSTR;
use windows::Win32::Foundation::HWND;
use windows::Win32::Globalization::{GetLocaleInfoEx, LCIDToLocaleName, LOCALE_SISO639LANGNAME, LOCALE_SNATIVEDISPLAYNAME, LOCALE_SPARENT};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, GetKeyboardLayout, VK_CAPITAL};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

static TICKER: Mutex<Option<Ticker>> = Mutex::new(None);

/// The window in front, its language (0 if unknown) and Caps Lock.
fn now() -> (HWND, u16, bool) {
    unsafe {
        let window = GetForegroundWindow();
        let thread = GetWindowThreadProcessId(window, None);
        let language = if thread == 0 { 0 } else { GetKeyboardLayout(thread).0 as usize as u16 };
        (window, language, GetKeyState(i32::from(VK_CAPITAL.0)) & 1 != 0)
    }
}

pub fn watch(on: bool) {
    let (mut last_window, mut last_language, mut last_caps) = (0, 0, None);
    *lock(&TICKER) = on.then(|| {
        Ticker::start(300, 150, move |_| {
            let (window, language, caps) = now();
            let same_window = window.0 as usize == last_window;
            if last_language != 0 && language != 0 && language != last_language && same_window {
                tell("lang", language, caps);
            }
            if last_caps.is_some_and(|was| was != caps) {
                tell("caps", if language != 0 { language } else { last_language }, caps);
            }
            if language != 0 {
                last_language = language;
            }
            last_caps = Some(caps);
            last_window = window.0 as usize;
        })
    });
}

pub fn report() {
    let (_, language, caps) = now();
    tell("query", language, caps);
}

fn tell(what: &str, language: u16, caps: bool) {
    let (code, name) = names(language);
    send(format!(
        r#"{{"type":"kbd","what":"{what}","lang":{language},"code":{},"name":{},"caps":{caps}}}"#,
        json::string(&code),
        json::string(&name)
    ));
}

/// "ar" and "العربية", "en" and "English": the language without its country or script.
fn names(language: u16) -> (String, String) {
    let mut locale = [0; 85];
    let no_language = matches!(language, 0 | 0x0400 | 0x0800 | 0x0C00 | 0x1000);
    if no_language || unsafe { LCIDToLocaleName(language.into(), Some(&mut locale), 0) } == 0 {
        return Default::default();
    }
    let ask = |locale: &[u16], what: u32| {
        let mut answer = [0; 128];
        unsafe { GetLocaleInfoEx(PCWSTR(locale.as_ptr()), what, Some(&mut answer)) };
        win::text(&answer)
    };
    let parent = win::wide(&ask(&locale, LOCALE_SPARENT));
    let name = ask(if parent.len() > 1 { &parent } else { &locale }, LOCALE_SNATIVEDISPLAYNAME);
    let name = name.split(" (").next().unwrap_or_default();
    let mut letters = name.chars();
    let name = match letters.next() {
        Some(first) if !matches!(first, 'ა'..='ჿ') => first.to_uppercase().chain(letters).collect(),
        _ => name.into(), // Georgian words don't start with a capital
    };
    (ask(&locale, LOCALE_SISO639LANGNAME), name)
}

#[cfg(test)]
mod tests {
    #[test]
    fn languages() {
        let name = |l| super::names(l);
        assert_eq!(name(0x0409), ("en".into(), "English".into()));
        assert_eq!(name(0x0c01), ("ar".into(), "العربية".into()));
        assert_eq!(name(0x040c), ("fr".into(), "Français".into()));
        assert_eq!(name(0x0804), ("zh".into(), "中文(简体)".into()));
        assert_eq!(name(0x081a), ("sr".into(), "Srpski".into()));
        assert_eq!(name(0x0437), ("ka".into(), "ქართული".into()));
        assert_eq!(name(0), Default::default());
        assert_eq!(name(0x0400), Default::default());
    }
}
