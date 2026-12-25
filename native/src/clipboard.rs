//! Says when something was copied, by looking at a counter that Windows keeps. What was copied is
//! not read here; Hilal reads it once, to see if it's a link to a file.
use crate::util::{lock, send, Ticker};
use std::sync::Mutex;
use windows::Win32::System::DataExchange::GetClipboardSequenceNumber;

static TICKER: Mutex<Option<Ticker>> = Mutex::new(None);

pub fn watch(on: bool) {
    let mut last = unsafe { GetClipboardSequenceNumber() };
    *lock(&TICKER) = on.then(|| {
        Ticker::start(700, 700, move |alive| {
            let now = unsafe { GetClipboardSequenceNumber() };
            if now != last && alive.get() {
                last = now;
                send(r#"{"type":"clipboard"}"#);
            }
        })
    });
}
