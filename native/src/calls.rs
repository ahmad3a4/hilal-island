//! Notices calls: an app made for them (Discord, Teams, Zoom...) that is using a microphone.
//! Windows only tells which app that is. Nothing is heard or recorded here.
use crate::sound::each_app;
use crate::util::{lock, send, Alive, Ticker};
use crate::{json, quiet, win};
use std::sync::Mutex;
use windows::Win32::Media::Audio::{eCapture, eRender, AudioSessionStateActive, EDataFlow};

/// Not WhatsApp or Telegram: they also use the microphone for voice messages.
const APPS: [&str; 15] = [
    "discord",
    "discordptb",
    "discordcanary",
    "vesktop",
    "ms-teams",
    "ms-teams_modulehost",
    "teams",
    "zoom",
    "aomhost64", // Zoom's helper for sound
    "slack",
    "webex",
    "ciscocollabhost",
    "teamspeak",
    "ts3client_win64",
    "mumble",
];

const LOOK_EVERY_MS: u64 = 2000;
/// It's a call when an app has the microphone this many looks in a row...
const STARTS: u8 = 2;
/// ...until it doesn't for this many. Changing headsets in a call takes a moment.
const ENDS: u8 = 2;

/// The call you're in, as the path of its app, and how sure we are about the next one.
struct Calls {
    now: Option<String>,
    maybe: Option<String>,
    looks: u8,
}

#[derive(Debug, PartialEq)]
enum News {
    Started(String),
    Ended,
}

impl Calls {
    const NONE: Calls = Calls { now: None, maybe: None, looks: 0 };

    fn look(&mut self, using: &[String]) -> Option<News> {
        if let Some(app) = &self.now {
            self.looks = if using.contains(app) { 0 } else { self.looks + 1 };
            if self.looks < ENDS {
                return None;
            }
            *self = Calls::NONE;
            return Some(News::Ended);
        }
        // Keep looking at the same app if there are two.
        let app = self.maybe.take().filter(|a| using.contains(a));
        if app.is_none() {
            self.looks = 0;
        }
        self.maybe = app.or_else(|| using.first().cloned());
        self.looks += u8::from(self.maybe.is_some());
        if self.looks < STARTS {
            return None;
        }
        self.looks = 0;
        self.now = self.maybe.take();
        self.now.clone().map(News::Started)
    }
}

struct State {
    calls: Calls,
    /// The processes of the call's app that had the microphone last.
    voice: Vec<u32>,
    ticker: Option<Ticker>,
}

static STATE: Mutex<State> = Mutex::new(State { calls: Calls::NONE, voice: Vec::new(), ticker: None });

pub fn watch(on: bool) {
    let mut s = lock(&STATE);
    s.ticker = on.then(|| Ticker::start(0, LOOK_EVERY_MS, tick));
    if !on && s.calls.now.is_some() {
        send(r#"{"type":"call","on":false}"#);
    }
    if !on {
        s.calls = Calls::NONE;
        quiet::give_back();
    }
}

/// Whether music gets quieter in calls, from now on.
pub fn set_quiet_music(on: bool) {
    quiet::allow(on);
    let s = lock(&STATE);
    match &s.calls.now {
        Some(app) if on => quiet::lower(app),
        _ => quiet::give_back(),
    }
}

fn tick(alive: &Alive) {
    let mut using = active(eCapture);
    using.retain(|(_, path)| for_calls(path));
    let mut s = lock(&STATE);
    if !alive.get() {
        return;
    }
    let mut apps: Vec<String> = using.iter().map(|(_, path)| path.clone()).collect();
    // Discord lets go of the microphone while you're muted. You're still in the call as long as
    // the same process plays the others. (Videos and pings in the app come from another one.)
    if let Some(app) = s.calls.now.as_ref().filter(|app| !apps.contains(app)) {
        if active(eRender).iter().any(|(pid, path)| path == app && s.voice.contains(pid)) {
            apps.push(app.clone());
        }
    }
    let news = s.calls.look(&apps);
    let voice: Vec<u32> = using.iter().filter(|(_, path)| Some(path) == s.calls.now.as_ref()).map(|(pid, _)| *pid).collect();
    if !voice.is_empty() {
        s.voice = voice;
    }
    match news {
        Some(News::Started(path)) => {
            let about = win::about(&path);
            let name = if about.description.is_empty() { win::stem(&path) } else { &about.description };
            let ago = u64::from(STARTS - 1) * LOOK_EVERY_MS;
            send(format!(r#"{{"type":"call","on":true,"name":{},"path":{},"ago":{ago}}}"#, json::string(name), json::string(&path)));
        }
        Some(News::Ended) => send(r#"{"type":"call","on":false}"#),
        None => {}
    }
    // Every time: the music may only start, or its app may only come back, now.
    match &s.calls.now {
        Some(app) => quiet::lower(app),
        None => quiet::give_back(),
    }
}

fn for_calls(path: &str) -> bool {
    APPS.contains(&win::stem(path).to_lowercase().as_str())
}

/// The processes that record (eCapture) or play (eRender) something now, with their paths.
fn active(flow: EDataFlow) -> Vec<(u32, String)> {
    let mut all = Vec::new();
    each_app(flow, |session| unsafe {
        if session.GetState()? == AudioSessionStateActive {
            let pid = session.GetProcessId()?;
            all.push((pid, win::path_of(pid)));
        }
        Ok(())
    });
    all
}

#[cfg(test)]
mod tests {
    use super::*;

    fn play(looks: &[&[&str]]) -> Vec<Option<News>> {
        let mut calls = Calls::NONE;
        looks.iter().map(|using| calls.look(&using.iter().map(ToString::to_string).collect::<Vec<_>>())).collect()
    }
    fn started(app: &str) -> Option<News> {
        Some(News::Started(app.into()))
    }

    #[test]
    fn a_call_starts_and_ends() {
        assert_eq!(play(&[&[], &["d"], &["d"], &["d"], &[], &[], &[]]), [None, None, started("d"), None, None, Some(News::Ended), None]);
    }

    #[test]
    fn short_moments_do_not_count() {
        // a microphone test, and another headset during a call
        assert_eq!(play(&[&["d"], &[], &["d"], &[]]), [None, None, None, None]);
        assert_eq!(play(&[&["d"], &["d"], &[], &["d"], &[], &["d"]]), [None, started("d"), None, None, None, None]);
    }

    #[test]
    fn two_apps() {
        // the call you were in first counts, then the other one
        assert_eq!(play(&[&["d"], &["z", "d"], &["z", "d"], &["z"], &["z"], &["z"], &["z"]]), [None, started("d"), None, None, Some(News::Ended), None, started("z")]);
        assert_eq!(play(&[&["d"], &["z"], &["z"]]), [None, None, started("z")]);
    }

    #[test]
    fn only_apps_for_calls() {
        assert!(for_calls(r"C:\Users\me\AppData\Local\Discord\app-1.0.9\Discord.exe"));
        assert!(for_calls(r"C:\Program Files\Zoom\bin\Zoom.exe") && for_calls(r"C:\x\ms-teams.exe"));
        assert!(!for_calls(r"C:\x\chrome.exe") && !for_calls(r"C:\Discord\game.exe") && !for_calls(""));
    }
}
