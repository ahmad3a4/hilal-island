//! Frames per second of the app in front, measured the way Game Bar and PresentMon do it: from
//! Windows' own trace events for every frame a DirectX app presents. Nothing touches the game.
//! Windows allows this only for administrators and members of "Performance Log Users"; Hilal can
//! add you to that group once, after which it works without admin rights.
use crate::util::{lock, send, spawn, Ticker};
use crate::{json, win};
use std::collections::HashMap;
use std::sync::mpsc::{channel, Receiver};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use windows::core::{w, Error, GUID, PCWSTR, PWSTR};
use windows::Win32::Foundation::{ERROR_ACCESS_DENIED, ERROR_SUCCESS};
use windows::Win32::System::Diagnostics::Etw::{
    CloseTrace, ControlTraceW, EnableTraceEx2, OpenTraceW, ProcessTrace, StartTraceW, CONTROLTRACE_HANDLE, EVENT_CONTROL_CODE_ENABLE_PROVIDER,
    EVENT_HEADER_FLAG_32_BIT_HEADER, EVENT_RECORD, EVENT_TRACE_CONTROL_STOP, EVENT_TRACE_LOGFILEW, EVENT_TRACE_PROPERTIES,
    EVENT_TRACE_REAL_TIME_MODE, PROCESSTRACE_HANDLE, PROCESS_TRACE_MODE_EVENT_RECORD, PROCESS_TRACE_MODE_REAL_TIME, TRACE_LEVEL_INFORMATION,
    WNODE_FLAG_TRACED_GUID,
};
use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

const NAME: PCWSTR = w!("Hilal FPS");
const SESSION: GUID = GUID::from_u128(0x3c6f1a52_6b0e_4d0a_9a8e_6e5b0f2a7c11);
const DXGI: GUID = GUID::from_u128(0xCA11C036_0102_4A2D_A6AD_F03CFED5D3C9); // Microsoft-Windows-DXGI
const D3D9: GUID = GUID::from_u128(0x783ACA0A_790E_4D7F_8451_AA850511C6B9); // Microsoft-Windows-D3D9

/// Frames since the last tick, for each process and swap chain.
type Frames = HashMap<(u32, u64), u32>;

struct Trace {
    handle: PROCESSTRACE_HANDLE,
    ended: Receiver<()>,
}

static WATCHING: Mutex<Option<(Trace, Ticker)>> = Mutex::new(None);
static FRAMES: Mutex<Option<Frames>> = Mutex::new(None);

/// Can we trace at all? Starts and stops a session right away.
pub fn probe() {
    let watching = lock(&WATCHING);
    let works = if watching.is_some() { Ok(()) } else { Trace::open().map(Trace::close) };
    send(works.map_or_else(|why| unavailable(&why), |()| r#"{"type":"fps","available":true}"#.into()));
}

pub fn watch(on: bool) {
    let mut watching = lock(&WATCHING);
    if on && watching.is_none() {
        match Trace::open() {
            Ok(trace) => {
                *lock(&FRAMES) = Some(Frames::new());
                let mut counter = Counter { since: Instant::now(), names: HashMap::new() };
                *watching = Some((trace, Ticker::start(1000, 1000, move |_| counter.tick())));
            }
            Err(why) => send(unavailable(&why)),
        }
    } else if !on {
        if let Some((trace, ticker)) = watching.take() {
            drop(ticker);
            trace.close();
            *lock(&FRAMES) = None;
        }
    }
}

fn unavailable(why: &str) -> String {
    format!(r#"{{"type":"fps","available":false,"reason":{}}}"#, json::string(why))
}

/// What Windows wants to know about a session, with room for its name after it.
#[repr(C)]
struct Properties {
    main: EVENT_TRACE_PROPERTIES,
    name: [u16; 256],
}

impl Properties {
    fn new() -> Properties {
        let mut p = Properties { main: EVENT_TRACE_PROPERTIES::default(), name: [0; 256] };
        p.main.Wnode.BufferSize = size_of::<Properties>() as u32;
        p.main.Wnode.Guid = SESSION;
        p.main.Wnode.ClientContext = 1; // the precise clock
        p.main.Wnode.Flags = WNODE_FLAG_TRACED_GUID;
        p.main.BufferSize = 64; // KB
        p.main.LogFileMode = EVENT_TRACE_REAL_TIME_MODE;
        p.main.FlushTimer = 1; // every second
        p.main.LoggerNameOffset = std::mem::offset_of!(Properties, name) as u32;
        p
    }
}

fn stop_session() {
    let mut p = Properties::new();
    let _ = unsafe { ControlTraceW(CONTROLTRACE_HANDLE::default(), NAME, (&raw mut p).cast(), EVENT_TRACE_CONTROL_STOP) };
}

impl Trace {
    /// Starts tracing, or says why it can't.
    fn open() -> Result<Trace, String> {
        stop_session(); // one left over from a crash
        let mut session = CONTROLTRACE_HANDLE::default();
        let mut p = Properties::new();
        unsafe {
            let error = StartTraceW(&mut session, NAME, (&raw mut p).cast());
            if error == ERROR_ACCESS_DENIED {
                return Err("permission".into());
            }
            if error != ERROR_SUCCESS {
                return Err(format!("error {}", error.0));
            }
            for provider in [DXGI, D3D9] {
                let _ = EnableTraceEx2(session, &provider, EVENT_CONTROL_CODE_ENABLE_PROVIDER.0, TRACE_LEVEL_INFORMATION as u8, u64::MAX, 0, 0, None);
            }
            let mut log = EVENT_TRACE_LOGFILEW { LoggerName: PWSTR(NAME.0.cast_mut()), ..Default::default() };
            log.Anonymous1.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
            log.Anonymous2.EventRecordCallback = Some(on_event);
            let handle = OpenTraceW(&mut log);
            if handle.Value == u64::MAX {
                let error = Error::from_thread();
                stop_session();
                return Err(format!("error open {}", error.code().0 & 0xffff));
            }
            let (done, ended) = channel();
            spawn(move || {
                let _ = ProcessTrace(&[handle], None, None); // until the session stops
                let _ = done.send(());
            });
            Ok(Trace { handle, ended })
        }
    }

    fn close(self) {
        stop_session(); // also ends ProcessTrace
        let _ = unsafe { CloseTrace(self.handle) };
        let _ = self.ended.recv_timeout(Duration::from_secs(3));
    }
}

/// Called for every traced event.
unsafe extern "system" fn on_event(record: *mut EVENT_RECORD) {
    if let Some(frame) = record.as_ref().and_then(|r| frame_of(r)) {
        if let Some(frames) = &mut *lock(&FRAMES) {
            *frames.entry(frame).or_insert(0) += 1;
        }
    }
}

/// The process and swap chain, if this event is a frame being shown.
unsafe fn frame_of(record: &EVENT_RECORD) -> Option<(u32, u64)> {
    let header = &record.EventHeader;
    let dxgi = header.ProviderId == DXGI;
    let present = match header.EventDescriptor.Id {
        42 | 55 => dxgi,                // Present_Start, PresentMultiplaneOverlay_Start
        1 => header.ProviderId == D3D9, // D3D9 Present_Start
        _ => false,
    };
    if !present {
        return None;
    }
    // The event's data starts with the swap chain pointer, then the present flags.
    let pointer = if u32::from(header.Flags) & EVENT_HEADER_FLAG_32_BIT_HEADER != 0 { 4 } else { 8 };
    let (mut chain, mut flags) = (0, 0);
    if !record.UserData.is_null() && usize::from(record.UserDataLength) >= pointer + 4 {
        let data = record.UserData.cast::<u8>();
        chain = if pointer == 8 { data.cast::<u64>().read_unaligned() } else { data.cast::<u32>().read_unaligned().into() };
        flags = data.add(pointer).cast::<u32>().read_unaligned();
    }
    // DXGI_PRESENT_TEST: the game only checks whether its window is visible; no frame is shown.
    if dxgi && flags & 1 != 0 {
        None
    } else {
        Some((header.ProcessId, chain))
    }
}

struct Counter {
    since: Instant,
    names: HashMap<u32, String>,
}

impl Counter {
    /// Once a second: the app in front, and the three apps drawing the most frames.
    fn tick(&mut self) {
        let Some(frames) = lock(&FRAMES).as_mut().map(std::mem::take) else { return };
        let seconds = self.since.elapsed().as_secs_f64();
        self.since = Instant::now();
        if seconds < 0.2 {
            return;
        }
        let apps = by_app(&frames);
        let window = unsafe { GetForegroundWindow() };
        let front = win::pid_of(window);
        let fps = |frames: u32| json::number((f64::from(frames) / seconds).round_ties_even());
        let shown = apps.iter().find(|a| a.0 == front).map_or(0, |a| a.1);
        let top: Vec<String> =
            apps.iter().take(3).map(|&(pid, n)| format!(r#"{{"pid":{pid},"app":{},"fps":{}}}"#, json::string(&self.name(pid)), fps(n))).collect();
        let app = if front == 0 { String::new() } else { self.name(front) };
        send(format!(
            r#"{{"type":"fps","available":true,"pid":{front},"app":{},"title":{},"fps":{},"top":[{}]}}"#,
            json::string(&app),
            json::string(&win::title(window)),
            fps(shown),
            top.join(",")
        ));
    }

    fn name(&mut self, pid: u32) -> String {
        if self.names.len() > 200 {
            self.names.clear();
        }
        self.names.entry(pid).or_insert_with(|| win::name_of(pid).unwrap_or_else(|| "?".into())).clone()
    }
}

/// Each app's frames are those of its busiest swap chain; the busiest app comes first.
fn by_app(frames: &Frames) -> Vec<(u32, u32)> {
    let mut apps: HashMap<u32, u32> = HashMap::new();
    for (&(pid, _), &n) in frames {
        let most = apps.entry(pid).or_insert(0);
        *most = n.max(*most);
    }
    let mut apps: Vec<_> = apps.into_iter().collect();
    apps.sort_by_key(|&(pid, n)| (std::cmp::Reverse(n), pid));
    apps
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(provider: GUID, id: u16, flags: u16, data: &[u8]) -> Option<(u32, u64)> {
        let mut r = EVENT_RECORD::default();
        r.EventHeader.ProviderId = provider;
        r.EventHeader.ProcessId = 7;
        r.EventHeader.Flags = flags;
        r.EventHeader.EventDescriptor.Id = id;
        r.UserDataLength = data.len() as u16;
        r.UserData = data.as_ptr().cast_mut().cast();
        unsafe { frame_of(&r) }
    }

    #[test]
    fn frames_are_recognised() {
        let shown = [1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0];
        let tested = [1, 2, 3, 4, 5, 6, 7, 8, 1, 0, 0, 0];
        let chain = 0x0807060504030201;
        assert_eq!(event(DXGI, 42, 0, &shown), Some((7, chain)));
        assert_eq!(event(DXGI, 55, 0, &shown), Some((7, chain)));
        assert_eq!(event(DXGI, 42, 0, &tested), None);
        assert_eq!(event(DXGI, 43, 0, &shown), None);
        assert_eq!(event(DXGI, 1, 0, &shown), None);
        assert_eq!(event(D3D9, 1, 0, &tested), Some((7, chain)));
        assert_eq!(event(DXGI, 42, 0x20, &[1, 2, 3, 4, 0, 0, 0, 0]), Some((7, 0x04030201)));
        assert_eq!(event(DXGI, 42, 0, &[]), Some((7, 0)));
        assert_eq!(event(SESSION, 42, 0, &shown), None);
    }

    #[test]
    fn busiest_swap_chain_counts() {
        let frames = Frames::from([((1, 10), 60), ((1, 11), 144), ((2, 10), 30), ((3, 1), 200)]);
        assert_eq!(by_app(&frames), [(3, 200), (1, 144), (2, 30)]);
    }
}
