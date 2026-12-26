//! Makes your music quieter during a call, and gives it its volume back after.
//!
//! Windows remembers the volume of every app for good. So what it was is written down before it
//! changes, and an app that is closed when the call ends gets it back when it plays again.
use crate::sound::{each_app, own_text, OURS};
use crate::util::lock;
use crate::{media, win};
use std::path::PathBuf;
use std::sync::Mutex;
use windows::core::{Interface, Result};
use windows::Win32::Media::Audio::{eRender, IAudioSessionControl2, ISimpleAudioVolume};

/// How loud the music still is in a call.
const LEVEL: f32 = 0.3;

#[derive(Debug, PartialEq)]
struct Lowered {
    /// Windows' id for an app's sound on one device. It stays the same when the app is restarted.
    id: String,
    before: f32,
    now: f32,
}

struct State {
    allowed: bool,
    list: Vec<Lowered>,
    /// The single streams we have looked at. An app can have several, and get new ones.
    seen: Vec<String>,
}

static STATE: Mutex<State> = Mutex::new(State { allowed: false, list: Vec::new(), seen: Vec::new() });

fn same(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.01
}

fn file() -> PathBuf {
    std::env::temp_dir().join("hilal-quiet.txt")
}

fn write(list: &[Lowered]) -> String {
    list.iter().map(|l| format!("{}\t{}\t{}\r\n", l.before, l.now, l.id)).collect()
}

fn read(text: &str) -> Vec<Lowered> {
    let level = |s: Option<&str>| s?.parse::<f32>().ok().filter(|v| (0.0..=1.0).contains(v));
    text.lines()
        .filter_map(|line| {
            let mut p = line.splitn(3, '\t');
            Some(Lowered { before: level(p.next())?, now: level(p.next())?, id: p.next()?.into() })
        })
        .collect()
}

fn save(list: &[Lowered]) -> bool {
    if list.is_empty() {
        let _ = std::fs::remove_file(file());
        return true;
    }
    std::fs::write(file(), write(list)).is_ok()
}

/// After a crash, or for apps that were closed when the last call ended.
pub fn recover() {
    if let Ok(text) = std::fs::read_to_string(file()) {
        lock(&STATE).list = read(&text);
        give_back();
    }
}

pub fn allow(on: bool) {
    lock(&STATE).allowed = on;
}

/// Whether this program is the one that plays, by the name that Windows' media controls have for it:
/// "Spotify.exe", "Chrome", "Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic"...
fn plays(aumid: &str, path: &str) -> bool {
    let (aumid, path) = (aumid.to_lowercase(), path.to_lowercase());
    let name = win::stem(&path);
    if name.len() >= 3 && aumid.contains(name) {
        return true;
    }
    if let Some((package, _)) = aumid.split_once('_') {
        if path.contains(&format!(r"\windowsapps\{package}_")) {
            return true;
        }
    }
    name == "firefox" && aumid.len() == 16 && aumid.bytes().all(|b| b.is_ascii_hexdigit()) // its name is a number
}

/// One stream's volume, Windows' id for its app on this device, and the id of the stream itself.
fn parts(session: &IAudioSessionControl2) -> Result<(ISimpleAudioVolume, String, String)> {
    unsafe { Ok((session.cast()?, own_text(session.GetSessionIdentifier()?), own_text(session.GetSessionInstanceIdentifier()?))) }
}

/// Lowers what is playing, except for the app you're in the call with.
pub fn lower(call: &str) {
    let mut state = lock(&STATE);
    if !state.allowed {
        return;
    }
    let playing = media::playing();
    if playing.is_empty() {
        return;
    }
    let State { list, seen, .. } = &mut *state;
    each_app(eRender, |session| unsafe {
        let path = win::path_of(session.GetProcessId()?);
        if path == call || !playing.iter().any(|aumid| plays(aumid, &path)) {
            return Ok(());
        }
        let (volume, id, stream) = parts(session)?;
        if seen.contains(&stream) {
            return Ok(()); // turned up by you since? Then that's how you want it.
        }
        seen.push(stream);
        let is = volume.GetMasterVolume()?;
        let known = list.iter().find(|l| l.id == id).map(|l| (l.before, l.now));
        let now = match known {
            Some((before, now)) if same(is, before) => now,
            Some(_) => return Ok(()),
            None => {
                let now = is * LEVEL;
                if same(is, now) {
                    return Ok(()); // silent already
                }
                list.push(Lowered { id, before: is, now });
                if !save(list) {
                    list.pop();
                    return Ok(());
                }
                now
            }
        };
        volume.SetMasterVolume(now, &OURS)
    });
}

pub fn give_back() {
    let mut state = lock(&STATE);
    state.seen.clear();
    if state.list.is_empty() {
        return;
    }
    let mut back = Vec::new();
    each_app(eRender, |session| unsafe {
        let (volume, id, _) = parts(session)?;
        if let Some(l) = state.list.iter().find(|l| l.id == id) {
            // Changed by you during the call? Then it stays like that.
            if same(volume.GetMasterVolume()?, l.now) {
                volume.SetMasterVolume(l.before, &OURS)?;
            }
            back.push(id);
        }
        Ok(())
    });
    if !back.is_empty() {
        state.list.retain(|l| !back.contains(&l.id));
        save(&state.list);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn who_is_playing() {
        assert!(plays("Spotify.exe", r"C:\Users\me\AppData\Roaming\Spotify\Spotify.exe"));
        assert!(plays("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", r"C:\Program Files\WindowsApps\SpotifyAB.SpotifyMusic_1.2_x64__zpdnekdrzrea0\Spotify.exe"));
        assert!(plays("Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic", r"C:\Program Files\WindowsApps\Microsoft.ZuneMusic_11.2_x64__8wekyb3d8bbwe\Microsoft.Media.Player.exe"));
        assert!(plays("Chrome._crx_abc", r"C:\Program Files\Google\Chrome\Application\chrome.exe") && plays("MSEdge", r"C:\x\msedge.exe"));
        assert!(plays("308046B0AF4A39CB", r"C:\Program Files\Mozilla Firefox\firefox.exe"));
        assert!(!plays("Spotify.exe", r"C:\Games\game.exe") && !plays("308046B0AF4A39CB", r"C:\x\chrome.exe") && !plays("Chrome", "") && !plays("", r"C:\x\chrome.exe"));
    }

    #[test]
    fn what_was_written_down_is_read_again() {
        let list = vec![Lowered { id: r"{0.0.0}.{a}|\Device\x\Spotify.exe%b{0}".into(), before: 0.8, now: 0.8 * LEVEL }, Lowered { id: "موسيقى".into(), before: 1.0, now: LEVEL }];
        assert_eq!(read(&write(&list)), list);
        assert_eq!(read("nonsense\r\n0.5\t7\tid\r\nNaN\t0.1\tid\r\n0.5\t0.15"), []);
    }
}
