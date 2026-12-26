//! The volume (with changes made anywhere), each app's own volume, and their live levels.
//! Everything works on the default output device and follows it when you switch devices.
use crate::util::{lock, report, send, spawn, Alive, Ticker};
use crate::{json, mic, win};
use std::collections::BTreeMap;
use std::sync::Mutex;
use windows::core::{implement, Interface, Result, GUID, PCWSTR, PWSTR};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Foundation::PROPERTYKEY;
use windows::Win32::Foundation::S_OK;
use windows::Win32::Media::Audio::Endpoints::{
    IAudioEndpointVolume, IAudioEndpointVolumeCallback, IAudioEndpointVolumeCallback_Impl, IAudioMeterInformation,
};
use windows::Win32::Media::Audio::{
    eCapture, eCommunications, eConsole, eRender, AudioSessionStateActive, AudioSessionStateExpired, EDataFlow, ERole, IAudioSessionControl2,
    IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, IMMNotificationClient, IMMNotificationClient_Impl, ISimpleAudioVolume, MMDeviceEnumerator,
    AUDIO_VOLUME_NOTIFICATION_DATA, DEVICE_STATE, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_ALL, STGM_READ};

/// Changes we make carry this id, so we can tell our own apart when Windows reports them.
pub const OURS: GUID = GUID::from_u128(0x6c1f3c9e_6a4b_4d1e_9a51_48a5e1a1b7d2);

struct State {
    devices: Option<IMMDeviceEnumerator>,
    watcher: Option<IMMNotificationClient>,
    volume: Option<IAudioEndpointVolume>,
    meter: Option<IAudioMeterInformation>,
    sessions: Option<IAudioSessionManager2>,
    callback: Option<IAudioEndpointVolumeCallback>,
    apps: Vec<App>,
    descriptions: BTreeMap<String, String>,
    ticker: Option<Ticker>,
    last_mixer: String,
}

// Windows' audio objects may be used from any thread of the multithreaded apartment, where all of ours are.
unsafe impl Send for State {}

static STATE: Mutex<State> = Mutex::new(State {
    devices: None,
    watcher: None,
    volume: None,
    meter: None,
    sessions: None,
    callback: None,
    apps: Vec::new(),
    descriptions: BTreeMap::new(),
    ticker: None,
    last_mixer: String::new(),
});

/// Has a lock of its own, because Windows reports changes while we may be holding STATE.
static DEVICE: Mutex<String> = Mutex::new(String::new());

struct App {
    pid: u32,
    system: bool,
    active: bool,
    name: String,
    path: String,
    volumes: Vec<ISimpleAudioVolume>,
    meters: Vec<IAudioMeterInformation>,
}

pub fn enumerator() -> Result<IMMDeviceEnumerator> {
    unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }
}

pub fn start() {
    let started = enumerator().and_then(|devices| {
        let watcher: IMMNotificationClient = DeviceWatcher.into();
        let mut state = lock(&STATE);
        state.devices = Some(devices.clone());
        unsafe { devices.RegisterEndpointNotificationCallback(&watcher)? };
        state.watcher = Some(watcher);
        Ok(())
    });
    report("sound", started);
    attach();
}

/// (Re)connects to the default output device.
pub fn attach() {
    let watching = {
        let s = &mut *lock(&STATE);
        if let (Some(volume), Some(callback)) = (&s.volume, &s.callback) {
            let _ = unsafe { volume.UnregisterControlChangeNotify(callback) };
        }
        (s.volume, s.meter, s.sessions) = (None, None, None);
        s.apps.clear();
        lock(&DEVICE).clear();
        if s.devices.is_some() {
            let connected = s.connect();
            report("sound device", connected);
        }
        s.last_mixer.clear();
        s.ticker.is_some()
    };
    send_master("device");
    if watching {
        send_mixer(true);
    }
}

/// The name Windows shows for a sound device.
pub fn friendly_name(device: &IMMDevice) -> String {
    const KEY: PROPERTYKEY = PKEY_Device_FriendlyName;
    unsafe { device.OpenPropertyStore(STGM_READ).and_then(|store| store.GetValue(&KEY)) }.map(|v| v.to_string()).unwrap_or_default()
}

pub fn send_master(source: &str) {
    let now = lock(&STATE).volume.as_ref().and_then(|v| unsafe { Some((v.GetMasterVolumeLevelScalar().ok()?, v.GetMute().ok()?.as_bool())) });
    let (level, muted) = now.unwrap_or_default();
    send_volume(now.is_some(), level, muted, source);
}

fn send_volume(ok: bool, level: f32, muted: bool, source: &str) {
    let device = json::string(&lock(&DEVICE));
    send(format!(
        r#"{{"type":"volume","ok":{ok},"level":{},"muted":{muted},"device":{device},"source":{}}}"#,
        json::level(level),
        json::string(source)
    ));
}

/// Changes something about the volume, then says how it is now.
fn change(source: &str, act: impl FnOnce(&IAudioEndpointVolume) -> Result<()>) {
    {
        let state = lock(&STATE);
        let Some(volume) = &state.volume else { return };
        report("volume", act(volume));
    }
    send_master(source);
}

/// One press of a volume key (dir +1 / -1), or mute on/off (dir 0). Steps of 2%, like Windows.
pub fn step(dir: i32, source: &str) {
    change(source, |volume| unsafe {
        let muted = volume.GetMute()?.as_bool();
        if dir == 0 {
            return volume.SetMute(!muted, &OURS);
        }
        let units = (f64::from(volume.GetMasterVolumeLevelScalar()?) * 50.0).round_ties_even() as i32 + dir.signum();
        volume.SetMasterVolumeLevelScalar(units.clamp(0, 50) as f32 / 50.0, &OURS)?;
        if muted {
            volume.SetMute(false, &OURS)
        } else {
            Ok(())
        }
    });
}

pub fn set_master(level: f32) {
    change("island", |volume| unsafe {
        volume.SetMasterVolumeLevelScalar(level, &OURS)?;
        if level > 0.0 && volume.GetMute()?.as_bool() {
            volume.SetMute(false, &OURS)
        } else {
            Ok(())
        }
    });
}

pub fn set_mute(mute: bool) {
    change("island", |volume| unsafe { volume.SetMute(mute, &OURS) });
}

// ---------------------------------------------------------------- the mixer

/// Everything that plays (or could play) sound through `manager`, except what has ended.
pub fn each_session(manager: &IAudioSessionManager2, mut visit: impl FnMut(IAudioSessionControl2) -> Result<()>) -> Result<()> {
    unsafe {
        let list = manager.GetSessionEnumerator()?;
        for i in 0..list.GetCount()? {
            let seen = (|| {
                let session: IAudioSessionControl2 = list.GetSession(i)?.cast()?;
                if session.GetState()? == AudioSessionStateExpired {
                    Ok(())
                } else {
                    visit(session)
                }
            })();
            report("audio session", seen);
        }
    }
    Ok(())
}

/// Every app's sound on all devices: what they play (eRender), or what they record (eCapture).
pub fn each_app(flow: EDataFlow, mut visit: impl FnMut(&IAudioSessionControl2) -> Result<()>) {
    let all = (|| unsafe {
        let devices = enumerator()?.EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE)?;
        for i in 0..devices.GetCount()? {
            let one = (|| {
                let manager: IAudioSessionManager2 = devices.Item(i)?.Activate(CLSCTX_ALL, None)?;
                each_session(&manager, |session| if is_system(&session) { Ok(()) } else { visit(&session) })
            })();
            report("audio device", one);
        }
        Ok(())
    })();
    report("audio devices", all);
}

/// Text that Windows made for us to keep, and to free.
pub fn own_text(p: PWSTR) -> String {
    if p.is_null() {
        return String::new();
    }
    let text = unsafe { p.to_string() }.unwrap_or_default();
    unsafe { CoTaskMemFree(Some(p.0.cast_const().cast())) };
    text
}

pub fn is_system(session: &IAudioSessionControl2) -> bool {
    unsafe { session.IsSystemSoundsSession() == S_OK }
}

impl State {
    fn connect(&mut self) -> Result<()> {
        let Some(devices) = &self.devices else { return Ok(()) };
        unsafe {
            let device = devices.GetDefaultAudioEndpoint(eRender, eConsole)?;
            *lock(&DEVICE) = friendly_name(&device);
            let volume: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;
            self.meter = Some(device.Activate(CLSCTX_ALL, None)?);
            self.sessions = Some(device.Activate(CLSCTX_ALL, None)?);
            let callback = self.callback.get_or_insert_with(|| VolumeCallback.into());
            volume.RegisterControlChangeNotify(&*callback)?;
            self.volume = Some(volume);
        }
        Ok(())
    }

    fn refresh_apps(&mut self) {
        // Let go of the old list first: Windows leaks a little memory each time if both exist.
        self.apps.clear();
        let mut apps: Vec<App> = Vec::new();
        let descriptions = &mut self.descriptions;
        if let Some(manager) = &self.sessions {
            let listed = each_session(manager, |session| {
                let system = is_system(&session);
                let pid = if system { 0 } else { unsafe { session.GetProcessId() }.unwrap_or(0) };
                let at = apps.iter().position(|a| a.pid == pid && a.system == system).unwrap_or_else(|| {
                    let path = if system { String::new() } else { win::path_of(pid) };
                    let name = if system { "System sounds".into() } else { name_of(&session, pid, &path, descriptions) };
                    apps.push(App { pid, system, active: false, name, path, volumes: Vec::new(), meters: Vec::new() });
                    apps.len() - 1
                });
                let app = &mut apps[at];
                app.active |= unsafe { session.GetState()? } == AudioSessionStateActive;
                app.volumes.extend(session.cast::<ISimpleAudioVolume>());
                app.meters.extend(session.cast::<IAudioMeterInformation>());
                Ok(())
            });
            report("mixer", listed);
        }
        self.apps = apps;
    }

    /// Pid 0 means the system sounds.
    fn find(&mut self, pid: u32) -> Option<&App> {
        let wanted = |a: &App| if pid == 0 { a.system } else { !a.system && a.pid == pid };
        if !self.apps.iter().any(wanted) {
            self.refresh_apps();
        }
        self.apps.iter().find(|a| wanted(a))
    }
}

/// What to call an app: its file's description, the name it gave its sound, or its file name.
fn name_of(session: &IAudioSessionControl2, pid: u32, path: &str, descriptions: &mut BTreeMap<String, String>) -> String {
    if !path.is_empty() {
        let description = descriptions.entry(path.into()).or_insert_with(|| win::about(path).description);
        if !description.is_empty() {
            return description.clone();
        }
    }
    if let Ok(given) = unsafe { session.GetDisplayName() }.map(own_text) {
        if !given.is_empty() && !given.starts_with('@') {
            return given;
        }
    }
    if path.is_empty() {
        format!("App {pid}")
    } else {
        win::stem(path).into()
    }
}

pub fn send_mixer(force: bool) {
    let message = {
        let s = &mut *lock(&STATE);
        s.refresh_apps();
        let apps: Vec<String> = s
            .apps
            .iter()
            .map(|a| {
                let first = a.volumes.first();
                let volume = first.and_then(|v| unsafe { v.GetMasterVolume() }.ok()).unwrap_or(1.0);
                let muted = first.and_then(|v| unsafe { v.GetMute() }.ok()).is_some_and(|m| m.as_bool());
                format!(
                    r#"{{"pid":{},"name":{},"path":{},"volume":{},"muted":{muted},"active":{},"system":{}}}"#,
                    a.pid,
                    json::string(&a.name),
                    json::string(&a.path),
                    json::level(volume),
                    a.active,
                    a.system
                )
            })
            .collect();
        let message = format!(r#"{{"type":"mixer","device":{},"apps":[{}]}}"#, json::string(&lock(&DEVICE)), apps.join(","));
        if !force && message == s.last_mixer {
            return;
        }
        s.last_mixer.clone_from(&message);
        message
    };
    send(message);
}

/// While the Sound tab is open: live levels ten times a second, the app list every second.
pub fn watch(on: bool) {
    let mut ticks = 0u32;
    lock(&STATE).ticker = on.then(|| {
        Ticker::start(0, 100, move |alive| {
            if ticks % 10 == 0 {
                send_mixer(ticks == 0);
            }
            ticks = ticks.wrapping_add(1);
            send_peaks(alive);
        })
    });
}

fn send_peaks(alive: &Alive) {
    let peak = |m: &IAudioMeterInformation| unsafe { m.GetPeakValue() }.unwrap_or(0.0);
    let message = {
        let s = lock(&STATE);
        if !alive.get() {
            return;
        }
        let apps: Vec<String> = s
            .apps
            .iter()
            .map(|a| {
                let key = if a.system { "system".into() } else { a.pid.to_string() };
                format!(r#""{key}":{}"#, json::level(a.meters.iter().map(peak).fold(0.0, f32::max)))
            })
            .collect();
        format!(r#"{{"type":"peaks","master":{},"apps":{{{}}}}}"#, json::level(s.meter.as_ref().map_or(0.0, peak)), apps.join(","))
    };
    send(message);
}

pub fn set_app(pid: u32, level: f32) {
    let mut s = lock(&STATE);
    let Some(app) = s.find(pid) else { return };
    for v in &app.volumes {
        unsafe {
            if v.SetMasterVolume(level, &OURS).is_ok() && level > 0.0 && v.GetMute().is_ok_and(|m| m.as_bool()) {
                let _ = v.SetMute(false, &OURS);
            }
        }
    }
}

pub fn mute_app(pid: u32, mute: bool) {
    {
        let mut s = lock(&STATE);
        let Some(app) = s.find(pid) else { return };
        for v in &app.volumes {
            let _ = unsafe { v.SetMute(mute, &OURS) };
        }
    }
    send_mixer(true);
}

// ------------------------------------------------------- what Windows tells us

#[implement(IAudioEndpointVolumeCallback)]
struct VolumeCallback;

impl IAudioEndpointVolumeCallback_Impl for VolumeCallback_Impl {
    fn OnNotify(&self, data: *mut AUDIO_VOLUME_NOTIFICATION_DATA) -> Result<()> {
        // Our own changes were already reported by whoever made them.
        if let Some(n) = unsafe { data.as_ref() }.filter(|n| n.guidEventContext != OURS) {
            send_volume(true, n.fMasterVolume, n.bMuted.as_bool(), "change");
        }
        Ok(())
    }
}

#[implement(IMMNotificationClient)]
struct DeviceWatcher;

impl IMMNotificationClient_Impl for DeviceWatcher_Impl {
    fn OnDefaultDeviceChanged(&self, flow: EDataFlow, role: ERole, _id: &PCWSTR) -> Result<()> {
        // Never do audio work in here. For sound: only the speakers or headphones you hear from.
        if flow == eRender && role == eConsole {
            spawn(attach);
        }
        // For the microphone: the one for apps, or the one for calls.
        if flow == eCapture && (role == eConsole || role == eCommunications) {
            spawn(mic::attach);
        }
        Ok(())
    }

    fn OnDeviceStateChanged(&self, _id: &PCWSTR, _state: DEVICE_STATE) -> Result<()> {
        Ok(())
    }
    fn OnDeviceAdded(&self, _id: &PCWSTR) -> Result<()> {
        Ok(())
    }
    fn OnDeviceRemoved(&self, _id: &PCWSTR) -> Result<()> {
        Ok(())
    }
    fn OnPropertyValueChanged(&self, _id: &PCWSTR, _key: &PROPERTYKEY) -> Result<()> {
        Ok(())
    }
}
