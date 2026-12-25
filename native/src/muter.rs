//! Mutes the other apps during the azan, and gives them their sound back.
use crate::sound::{each_session, enumerator, is_system};
use crate::util::{lock, report, send};
use std::path::PathBuf;
use std::sync::Mutex;
use windows::core::{Interface, Result, GUID};
use windows::Win32::Media::Audio::{eRender, IAudioSessionManager2, ISimpleAudioVolume, DEVICE_STATE_ACTIVE};
use windows::Win32::System::Com::{CoTaskMemFree, CLSCTX_ALL};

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
        each_app(|volume, pid, session| unsafe {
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
    each_app(|volume, _, session| if ours.contains(&session.as_str()) { unsafe { volume.SetMute(false, &GUID::zeroed()) } } else { Ok(()) });
    let _ = std::fs::remove_file(recovery_file());
}

/// Every app's sound on every output device: its volume, process and Windows' id for it.
fn each_app(mut visit: impl FnMut(ISimpleAudioVolume, u32, String) -> Result<()>) {
    let all = (|| unsafe {
        let devices = enumerator()?.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        for i in 0..devices.GetCount()? {
            let one = (|| {
                let manager: IAudioSessionManager2 = devices.Item(i)?.Activate(CLSCTX_ALL, None)?;
                each_session(&manager, |session| {
                    if is_system(&session) {
                        return Ok(());
                    }
                    let id = session.GetSessionInstanceIdentifier().map(|p| {
                        let text = p.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(p.0.cast_const().cast()));
                        text
                    });
                    visit(session.cast()?, session.GetProcessId().unwrap_or(0), id.unwrap_or_default())
                })
            })();
            report("audio device", one);
        }
        Ok(())
    })();
    report("audio devices", all);
}
