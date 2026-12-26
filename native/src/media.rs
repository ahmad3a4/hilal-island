//! What is playing (Windows' media sessions), and play / pause / next / seek.
use crate::json;
use crate::util::{describe, lock, log, report, send, wait};
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use windows::core::Result;
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};

static MANAGER: OnceLock<Manager> = OnceLock::new();
static KICK: Mutex<Option<SyncSender<()>>> = Mutex::new(None);

const BIGGEST_COVER: u64 = 4 * 1024 * 1024;

pub fn start() {
    let manager = match Manager::RequestAsync().and_then(|op| wait(op, 10000)) {
        Ok(m) => m,
        Err(e) => return log(format!("media unavailable: {}", describe(&e))),
    };
    // One waiting kick is enough: it is answered with everything that happened before it.
    let (kick_tx, kicks) = sync_channel(1);
    *lock(&KICK) = Some(kick_tx);
    let events = (|| {
        manager.SessionsChanged(&TypedEventHandler::new(|_, _| {
            kick();
            Ok(())
        }))?;
        manager.CurrentSessionChanged(&TypedEventHandler::new(|_, _| {
            kick();
            Ok(())
        }))
    })();
    report("media events unavailable", events);
    let _ = MANAGER.set(manager.clone());

    crate::util::spawn(move || {
        let mut watcher = Watcher::default();
        let mut pause = Duration::from_millis(100);
        loop {
            // Events give instant updates; looking every second keeps things fresh if one is missed.
            let _ = kicks.recv_timeout(pause);
            pause = Duration::from_secs(1);
            report("media refresh", watcher.refresh(&manager));
        }
    });
}

/// Look again, now.
pub fn kick() {
    if let Some(k) = &*lock(&KICK) {
        let _ = k.try_send(());
    }
}

/// The sessions with an id for each: the app's own id, plus #1, #2... if it has several.
fn sessions(manager: &Manager) -> Result<Vec<(Session, String, String)>> {
    let mut counts: HashMap<String, usize> = HashMap::new();
    let mut list = Vec::new();
    for s in manager.GetSessions()? {
        let aumid = s.SourceAppUserModelId().map(|a| a.to_string_lossy()).unwrap_or_default();
        let n = counts.entry(aumid.clone()).or_insert(0);
        let id = if *n == 0 { aumid.clone() } else { format!("{aumid}#{n}") };
        *n += 1;
        list.push((s, id, aumid));
    }
    Ok(list)
}

#[derive(Default)]
struct Watcher {
    last: String,
    hooked: Vec<(Session, i64, i64)>,
    /// Covers are sent once per track. Some apps update the cover a moment after the title, so
    /// each is looked at a few times: how often so far, and what was sent.
    covers: HashMap<String, (u8, Option<u64>)>,
}

impl Watcher {
    fn refresh(&mut self, manager: &Manager) -> Result<()> {
        let list = sessions(manager)?;
        let front = manager.GetCurrentSession().and_then(|s| s.SourceAppUserModelId()).map(|a| a.to_string_lossy()).ok();
        self.hook(&list);
        let mut current = None;
        let mut parts = Vec::new();
        for (session, id, aumid) in &list {
            if current.is_none() && Some(aumid) == front.as_ref() {
                current = Some(id.as_str());
            }
            parts.extend(report("session", self.describe(session, id, aumid)));
        }
        let message = format!(r#"{{"type":"media","current":{},"sessions":[{}]}}"#, json::optional(current), parts.join(","));
        if message != self.last {
            self.last.clone_from(&message);
            send(message);
        }
        Ok(())
    }

    /// Listens to new sessions, and lets go of those that are gone.
    fn hook(&mut self, list: &[(Session, String, String)]) {
        self.hooked.retain(|(old, props, playback)| {
            let still_there = list.iter().any(|(s, ..)| s == old);
            if !still_there {
                let _ = old.RemoveMediaPropertiesChanged(*props);
                let _ = old.RemovePlaybackInfoChanged(*playback);
            }
            still_there
        });
        for (s, ..) in list {
            if self.hooked.iter().any(|(old, ..)| old == s) {
                continue;
            }
            let props = s
                .MediaPropertiesChanged(&TypedEventHandler::new(|_, _| {
                    kick();
                    Ok(())
                }))
                .unwrap_or(0);
            let playback = s
                .PlaybackInfoChanged(&TypedEventHandler::new(|_, _| {
                    kick();
                    Ok(())
                }))
                .unwrap_or(0);
            self.hooked.push((s.clone(), props, playback));
        }
    }

    fn describe(&mut self, s: &Session, id: &str, aumid: &str) -> Result<String> {
        let info = s.GetPlaybackInfo()?;
        let can = info.Controls()?;
        let time = s.GetTimelineProperties()?;
        let (mut title, mut artist, mut album, mut cover) = Default::default();
        if let Ok(p) = s.TryGetMediaPropertiesAsync().and_then(|op| wait(op, 3000)) {
            title = p.Title().unwrap_or_default().to_string_lossy();
            artist = p.Artist().unwrap_or_default().to_string_lossy();
            album = p.AlbumTitle().unwrap_or_default().to_string_lossy();
            if artist.is_empty() {
                artist = p.AlbumArtist().unwrap_or_default().to_string_lossy();
            }
            if let Ok(thumbnail) = p.Thumbnail() {
                let key = format!("{:016x}", hash(&(aumid, &title, &artist, &album)));
                report("thumb", self.send_cover(&key, &thumbnail));
                cover = Some(key);
            }
        }
        let start = time.StartTime()?.duration;
        let seconds = |ticks: i64| json::number((ticks - start) as f64 / 1e7);
        Ok(format!(
            concat!(
                r#"{{"id":{},"aumid":{},"title":{},"artist":{},"album":{},"status":"{}","pos":{},"dur":{},"upd":{},"#,
                r#""canPlay":{},"canPause":{},"canNext":{},"canPrev":{},"canSeek":{},"thumb":{}}}"#
            ),
            json::string(id),
            json::string(aumid),
            json::string(&title),
            json::string(&artist),
            json::string(&album),
            status_name(info.PlaybackStatus()?),
            seconds(time.Position()?.duration),
            seconds(time.EndTime()?.duration),
            unix_ms(time.LastUpdatedTime()?.universal_time),
            can.IsPlayEnabled()?,
            can.IsPauseEnabled()?,
            can.IsNextEnabled()?,
            can.IsPreviousEnabled()?,
            can.IsPlaybackPositionEnabled()?,
            json::optional(cover.as_deref()),
        ))
    }

    fn send_cover(&mut self, key: &str, thumbnail: &IRandomAccessStreamReference) -> Result<()> {
        if self.covers.len() > 200 {
            self.covers.clear();
        }
        let (looks, sent) = self.covers.entry(key.into()).or_default();
        if *looks >= 4 {
            return Ok(());
        }
        *looks += 1;
        let stream = wait(thumbnail.OpenReadAsync()?, 3000)?;
        let size = stream.Size()?;
        if size == 0 || size > BIGGEST_COVER {
            return Ok(());
        }
        let reader = DataReader::CreateDataReader(&stream)?;
        let loaded = wait(reader.LoadAsync(size as u32)?, 3000)?;
        let mut bytes = vec![0; loaded as usize];
        reader.ReadBytes(&mut bytes)?;
        let _ = (reader.Close(), stream.Close());
        let content = hash(&bytes);
        if *sent == Some(content) {
            return Ok(());
        }
        *sent = Some(content);
        let mime = stream.ContentType().unwrap_or_default().to_string_lossy();
        let mime = if mime.is_empty() { "image/png" } else { &mime };
        let data = format!("data:{mime};base64,{}", json::base64(&bytes));
        send(format!(r#"{{"type":"thumb","key":"{key}","data":{}}}"#, json::string(&data)));
        Ok(())
    }
}

fn hash(value: &impl Hash) -> u64 {
    let mut h = DefaultHasher::new();
    value.hash(&mut h);
    h.finish()
}

/// Windows counts in 100 ns steps from 1601.
fn unix_ms(universal: i64) -> i64 {
    universal.div_euclid(10_000) - 11_644_473_600_000
}

fn status_name(s: Status) -> &'static str {
    match s {
        Status::Playing => "playing",
        Status::Paused => "paused",
        Status::Stopped => "stopped",
        Status::Changing => "changing",
        Status::Opened => "opened",
        _ => "closed",
    }
}

fn find(id: &str) -> Option<Session> {
    let manager = MANAGER.get()?;
    if id.is_empty() {
        return manager.GetCurrentSession().ok();
    }
    sessions(manager).ok()?.into_iter().find(|(_, i, _)| i == id).map(|(s, ..)| s)
}

pub fn control(cmd: &str, id: &str) -> Result<()> {
    let Some(s) = find(id) else {
        log(format!("no media session for {id}"));
        return Ok(());
    };
    let op = match cmd {
        "play" => s.TryPlayAsync(),
        "pause" => s.TryPauseAsync(),
        "next" => s.TrySkipNextAsync(),
        "prev" => s.TrySkipPreviousAsync(),
        _ => s.TryTogglePlayPauseAsync(),
    };
    wait(op?, 3000)?;
    kick();
    Ok(())
}

pub fn seek(id: &str, seconds: f64) -> Result<()> {
    if let Some(s) = find(id) {
        let start = s.GetTimelineProperties()?.StartTime()?.duration;
        wait(s.TryChangePlaybackPositionAsync(start + (seconds * 1e7) as i64)?, 3000)?;
        kick();
    }
    Ok(())
}

/// Pauses everything that is playing and says which apps were paused, so they can be resumed
/// after the azan.
/// The apps that are playing now, by the names Windows has for them.
pub fn playing() -> Vec<String> {
    let all = MANAGER.get().and_then(|m| sessions(m).ok()).unwrap_or_default();
    let is_playing = |s: &Session| Ok::<_, windows::core::Error>(s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing);
    all.into_iter().filter(|(s, ..)| is_playing(s).unwrap_or(false)).map(|(_, _, aumid)| aumid).collect()
}

pub fn pause_all() {
    let mut paused = Vec::new();
    for (s, _, aumid) in MANAGER.get().and_then(|m| report("pause", sessions(m))).unwrap_or_default() {
        let result = (|| {
            if s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing {
                if wait(s.TryPauseAsync()?, 3000)? {
                    paused.push(json::string(&aumid));
                } else {
                    log(format!("pause refused by {aumid}"));
                }
            }
            Ok(())
        })();
        report("pause", result);
    }
    send(format!(r#"{{"type":"pausedall","ids":[{}]}}"#, paused.join(",")));
    kick();
}

pub fn resume(aumids: &[&str]) {
    for (s, _, aumid) in MANAGER.get().and_then(|m| report("resume", sessions(m))).unwrap_or_default() {
        if aumid.is_empty() || !aumids.contains(&aumid.as_str()) {
            continue;
        }
        let result = (|| {
            if s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Paused {
                wait(s.TryPlayAsync()?, 3000)?;
            }
            Ok(())
        })();
        report("resume", result);
    }
    kick();
}

#[cfg(test)]
mod tests {
    #[test]
    fn unix_time() {
        assert_eq!(super::unix_ms(0), -11_644_473_600_000);
        assert_eq!(super::unix_ms(116_444_736_000_009_999), 0);
        assert_eq!(super::unix_ms(116_444_736_000_010_000), 1);
    }
}
