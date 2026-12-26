//! Mutes the other apps during the azan, and gives them their sound back.
use crate::sound::{each_app, own_text};
use crate::util::{lock, send};
use std::path::PathBuf;
use std::sync::Mutex;
use windows::core::{Interface, Result, GUID};
use windows::Win32::Media::Audio::{eRender, ISimpleAudioVolume};

struct Muted {
    volume: ISimpleAudioVolume,
    session: String,
}

// See sound::State.
unsafe impl Send for Muted {}

static MUTED: Mutex<Vec<Muted>> = Mutex::new(Vec::new());

/// Remembers what we muted, so a crash can never leave apps silent.
fn recovery_file() -> PathBuf {
    std::env::temp_dir().join("hilal-muted.txt")
}

pub fn mute_others(except: &[u32]) {
    let mut count = 0;
    {
        let mut muted = lock(&MUTED);
        each_output(|volume, pid, session| unsafe {
            if !except.contains(&pid) && !volume.GetMute()?.as_bool() {
                volume.SetMute(true, &GUID::zeroed())?;
                muted.push(Muted { volume, session });
                count += 1;
            }
            Ok(())
        });
        let lines: String = muted.iter().map(|m| format!("{}\r\n", m.session)).collect();
        let _ = std::fs::write(recovery_file(), lines);
    }
    send(format!(r#"{{"type":"muted","count":{count}}}"#));
}

pub fn unmute_all() {
    let mut muted = lock(&MUTED);
    for m in muted.drain(..) {
        let _ = unsafe { m.volume.SetMute(false, &GUID::zeroed()) };
    }
    let _ = std::fs::remove_file(recovery_file());
}

pub fn recover_from_crash() {
    let Ok(text) = std::fs::read_to_string(recovery_file()) else { return };
    let ours: Vec<&str> = text.lines().collect();
    each_output(|volume, _, session| if ours.contains(&session.as_str()) { unsafe { volume.SetMute(false, &GUID::zeroed()) } } else { Ok(()) });
    let _ = std::fs::remove_file(recovery_file());
}

/// Every app's sound on every output device: its volume, process and Windows' id for it.
fn each_output(mut visit: impl FnMut(ISimpleAudioVolume, u32, String) -> Result<()>) {
    each_app(eRender, |session| unsafe {
        let id = session.GetSessionInstanceIdentifier().map(own_text);
        visit(session.cast()?, session.GetProcessId().unwrap_or(0), id.unwrap_or_default())
    });
}
