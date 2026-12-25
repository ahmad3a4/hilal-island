//! Mutes the microphone itself (the default recording device, for apps and for calls), so every
//! app goes quiet at once. Reports changes made anywhere, e.g. in Windows' own settings.
use crate::json;
use crate::sound::{enumerator, friendly_name, OURS};
use crate::util::{self, lock, send, spawn};
use std::sync::Mutex;
use windows::core::{implement, Result};
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioEndpointVolumeCallback, IAudioEndpointVolumeCallback_Impl};
use windows::Win32::Media::Audio::{eCapture, eCommunications, eConsole, IMMDeviceEnumerator, AUDIO_VOLUME_NOTIFICATION_DATA};
use windows::Win32::System::Com::{CoTaskMemFree, CLSCTX_ALL};

struct State {
    devices: Option<IMMDeviceEnumerator>,
    /// One, or two if calls use another microphone.
    microphones: Vec<(String, IAudioEndpointVolume, IAudioEndpointVolumeCallback)>,
    name: String,
}

// See sound::State.
unsafe impl Send for State {}

static STATE: Mutex<State> = Mutex::new(State { devices: None, microphones: Vec::new(), name: String::new() });

/// (Re)connects to the default microphones.
pub fn attach() {
    {
        let s = &mut *lock(&STATE);
        for (_, volume, callback) in s.microphones.drain(..) {
            let _ = unsafe { volume.UnregisterControlChangeNotify(&callback) };
        }
        s.name.clear();
        if s.devices.is_none() {
            s.devices = util::report("mic", enumerator());
        }
        if let Some(devices) = s.devices.clone() {
            for role in [eConsole, eCommunications] {
                // An error only means that there is no microphone for this role.
                let _ = unsafe { devices.GetDefaultAudioEndpoint(eCapture, role) }.and_then(|device| unsafe {
                    let p = device.GetId()?;
                    let id = p.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(p.0.cast_const().cast()));
                    if s.microphones.iter().any(|(known, ..)| *known == id) {
                        return Ok(());
                    }
                    if s.name.is_empty() {
                        s.name = friendly_name(&device);
                    }
                    let volume: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;
                    let callback: IAudioEndpointVolumeCallback = MicCallback.into();
                    volume.RegisterControlChangeNotify(&callback)?;
                    s.microphones.push((id, volume, callback));
                    Ok(())
                });
            }
        }
    }
    report("device");
}

impl State {
    fn muted(&self) -> bool {
        !self.microphones.is_empty() && self.microphones.iter().all(|(_, v, _)| unsafe { v.GetMute() }.is_ok_and(|m| m.as_bool()))
    }

    fn set(&self, mute: bool) {
        for (_, volume, _) in &self.microphones {
            util::report("mic", unsafe { volume.SetMute(mute, &OURS) });
        }
    }
}

pub fn set(mute: bool, source: &str) {
    lock(&STATE).set(mute);
    report(source);
}

pub fn toggle(source: &str) {
    {
        let s = lock(&STATE);
        s.set(!s.muted());
    }
    report(source);
}

pub fn report(source: &str) {
    let (ok, muted, name) = {
        let s = lock(&STATE);
        (!s.microphones.is_empty(), s.muted(), json::string(&s.name))
    };
    send(format!(r#"{{"type":"mic","ok":{ok},"muted":{muted},"device":{name},"source":{}}}"#, json::string(source)));
}

#[implement(IAudioEndpointVolumeCallback)]
struct MicCallback;

impl IAudioEndpointVolumeCallback_Impl for MicCallback_Impl {
    fn OnNotify(&self, data: *mut AUDIO_VOLUME_NOTIFICATION_DATA) -> Result<()> {
        // Changes made elsewhere (our own were reported already). No audio calls in here.
        if unsafe { data.as_ref() }.is_some_and(|n| n.guidEventContext != OURS) {
            spawn(|| report("change"));
        }
        Ok(())
    }
}
