//! GPU use, temperature and memory (NVIDIA through NVML; other GPUs: Windows' own "GPU Engine"
//! counters, the ones Task Manager shows, without temperature), network speed and free disk space.
//! Hilal reads CPU and memory itself. Runs only while Hilal asks for it.
use crate::util::{lock, send, Ticker};
use crate::{json, win};
use std::ffi::{c_char, c_int, c_uint, c_void, CStr};
use std::sync::Mutex;
use std::time::Instant;
use windows::core::{s, w, PCSTR, PCWSTR};
use windows::Win32::Foundation::HMODULE;
use windows::Win32::NetworkManagement::IpHelper::{
    GetAdaptersAddresses, GetIfEntry2, GAA_FLAG_SKIP_ANYCAST, GAA_FLAG_SKIP_DNS_SERVER, GAA_FLAG_SKIP_MULTICAST, IF_TYPE_SOFTWARE_LOOPBACK,
    IF_TYPE_TUNNEL, IP_ADAPTER_ADDRESSES_LH, MIB_IF_ROW2,
};
use windows::Win32::NetworkManagement::Ndis::IfOperStatusUp;
use windows::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_SYSTEM32};
use windows::Win32::System::Performance::{
    PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW, PDH_FMT_COUNTERVALUE_ITEM_W,
    PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY,
};

struct State {
    gpu: Option<Gpu>, // nothing until it is asked for
    network: Option<(u64, u64, Instant)>,
}

static TICKER: Mutex<Option<Ticker>> = Mutex::new(None);
static STATE: Mutex<State> = Mutex::new(State { gpu: None, network: None });

pub fn watch(on: bool) {
    let mut ticks = 0u32;
    *lock(&TICKER) = on.then(|| {
        lock(&STATE).network = None;
        Ticker::start(0, 1000, move |alive| {
            let s = &mut *lock(&STATE);
            if !alive.get() {
                return;
            }
            let gpu = s.gpu.get_or_insert_with(Gpu::find).read();
            let network = speed(&mut s.network);
            let disks = if ticks % 10 == 0 { format!(r#","disks":[{}]"#, disks().join(",")) } else { String::new() };
            ticks = ticks.wrapping_add(1);
            send(format!(r#"{{"type":"sysmon","gpu":{gpu},"net":{network}{disks}}}"#));
        })
    });
}

// ----------------------------------------------------------------------- gpu

enum Gpu {
    Nvidia(Nvml),
    Other { name: String, engines: Option<Engines> },
}

impl Gpu {
    fn find() -> Gpu {
        Nvml::load().map_or_else(|| Gpu::Other { name: card_name(), engines: Engines::open() }, Gpu::Nvidia)
    }

    fn read(&mut self) -> String {
        match self {
            Gpu::Nvidia(n) => n.read(),
            Gpu::Other { name, engines } => engines.as_mut().and_then(Engines::read).map_or_else(
                || "null".into(),
                |used| {
                    format!(
                        r#"{{"name":{},"util":{},"temp":null,"memUsed":null,"memTotal":null}}"#,
                        json::string(name),
                        json::number(used.round_ties_even())
                    )
                },
            ),
        }
    }
}

type Device = *mut c_void;

#[repr(C)]
#[derive(Default)]
struct Utilization {
    gpu: c_uint,
    memory: c_uint,
}

#[repr(C)]
#[derive(Default)]
struct Memory {
    total: u64,
    free: u64,
    used: u64,
}

/// NVIDIA's own library, which comes with the driver. 0 means success in all of its functions.
struct Nvml {
    device: Device,
    name: String,
    temperature: unsafe extern "C" fn(Device, c_int, *mut c_uint) -> c_int,
    utilization: unsafe extern "C" fn(Device, *mut Utilization) -> c_int,
    memory: unsafe extern "C" fn(Device, *mut Memory) -> c_int,
}

// The device is only a number for NVML, which may be called from any thread.
unsafe impl Send for Nvml {}

impl Nvml {
    fn load() -> Option<Nvml> {
        unsafe {
            let library = LoadLibraryExW(w!("nvml.dll"), None, LOAD_LIBRARY_SEARCH_SYSTEM32).ok()?;
            let init: unsafe extern "C" fn() -> c_int = function(library, s!("nvmlInit_v2"))?;
            let count: unsafe extern "C" fn(*mut c_uint) -> c_int = function(library, s!("nvmlDeviceGetCount_v2"))?;
            let handle: unsafe extern "C" fn(c_uint, *mut Device) -> c_int = function(library, s!("nvmlDeviceGetHandleByIndex_v2"))?;
            let name: unsafe extern "C" fn(Device, *mut c_char, c_uint) -> c_int = function(library, s!("nvmlDeviceGetName"))?;
            let mut this = Nvml {
                device: std::ptr::null_mut(),
                name: String::new(),
                temperature: function(library, s!("nvmlDeviceGetTemperature"))?,
                utilization: function(library, s!("nvmlDeviceGetUtilizationRates"))?,
                memory: function(library, s!("nvmlDeviceGetMemoryInfo"))?,
            };
            let mut cards = 0;
            if init() != 0 || count(&mut cards) != 0 || cards == 0 || handle(0, &mut this.device) != 0 {
                return None;
            }
            let mut text = [0; 96];
            if name(this.device, text.as_mut_ptr(), text.len() as u32 - 1) == 0 {
                this.name = CStr::from_ptr(text.as_ptr()).to_string_lossy().into_owned();
            }
            Some(this)
        }
    }

    fn read(&self) -> String {
        let (mut temp, mut used, mut memory) = (0, Utilization::default(), Memory::default());
        let (temp, used, memory) = unsafe {
            (
                ((self.temperature)(self.device, 0, &mut temp) == 0).then_some(temp),
                ((self.utilization)(self.device, &mut used) == 0).then_some(used.gpu),
                ((self.memory)(self.device, &mut memory) == 0).then_some(memory),
            )
        };
        format!(
            r#"{{"name":{},"util":{},"temp":{},"memUsed":{},"memTotal":{}}}"#,
            json::string(&self.name),
            json::maybe(used),
            json::maybe(temp),
            json::maybe(memory.as_ref().map(|m| m.used)),
            json::maybe(memory.as_ref().map(|m| m.total))
        )
    }
}

/// A function from a library. `F` has to be the type its documentation gives.
unsafe fn function<F: Copy>(library: HMODULE, name: PCSTR) -> Option<F> {
    const { assert!(size_of::<F>() == size_of::<usize>()) };
    GetProcAddress(library, name).map(|f| std::mem::transmute_copy(&f))
}

/// The card that drives the main screen.
fn card_name() -> String {
    use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, DISPLAY_DEVICEW, DISPLAY_DEVICE_PRIMARY_DEVICE};
    let mut first = String::new();
    for i in 0.. {
        let mut d = DISPLAY_DEVICEW { cb: size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
        if !unsafe { EnumDisplayDevicesW(None, i, &mut d, 0) }.as_bool() {
            break;
        }
        let name = win::text(&d.DeviceString);
        if d.StateFlags.contains(DISPLAY_DEVICE_PRIMARY_DEVICE) {
            return name;
        }
        if first.is_empty() {
            first = name;
        }
    }
    first
}

/// The 3D engines of all processes together, like Task Manager's GPU graph.
struct Engines {
    query: PDH_HQUERY,
    counter: PDH_HCOUNTER,
}

unsafe impl Send for Engines {}

impl Engines {
    fn open() -> Option<Engines> {
        let mut e = Engines { query: PDH_HQUERY::default(), counter: PDH_HCOUNTER::default() };
        unsafe {
            if PdhOpenQueryW(None, 0, &mut e.query) != 0 {
                return None;
            }
            if PdhAddEnglishCounterW(e.query, w!("\\GPU Engine(*)\\Utilization Percentage"), 0, &mut e.counter) != 0 {
                PdhCloseQuery(e.query);
                return None;
            }
            PdhCollectQueryData(e.query);
        }
        Some(e)
    }

    fn read(&mut self) -> Option<f64> {
        unsafe {
            if PdhCollectQueryData(self.query) != 0 {
                return None;
            }
            let (mut bytes, mut count) = (0, 0);
            PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, None);
            // The names come after the items in the same memory.
            let mut items = vec![PDH_FMT_COUNTERVALUE_ITEM_W::default(); (bytes as usize).div_ceil(size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>())];
            if bytes == 0 || PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, Some(items.as_mut_ptr())) != 0 {
                return Some(0.0); // it needs two looks to know how busy something is
            }
            let is_3d = |i: &&PDH_FMT_COUNTERVALUE_ITEM_W| i.szName.to_string().is_ok_and(|n| n.to_ascii_lowercase().ends_with("engtype_3d"));
            let valid = |i: &&PDH_FMT_COUNTERVALUE_ITEM_W| i.FmtValue.CStatus <= 1; // PDH_CSTATUS_VALID_DATA, PDH_CSTATUS_NEW_DATA
            Some(items[..count as usize].iter().filter(valid).filter(is_3d).map(|i| i.FmtValue.Anonymous.doubleValue).sum::<f64>().min(100.0))
        }
    }
}

// ------------------------------------------------------------------- network

/// Bytes per second since the last look.
fn speed(last: &mut Option<(u64, u64, Instant)>) -> String {
    let Some((rx, tx)) = traffic() else { return "null".into() };
    let now = Instant::now();
    let before = last.replace((rx, tx, now));
    before.map(|(rx0, tx0, then)| (rx0, tx0, (now - then).as_secs_f64())).filter(|b| b.2 > 0.2).map_or_else(
        || "null".into(),
        |(rx0, tx0, secs)| {
            let per_second = |now: u64, then: u64| json::number((now.saturating_sub(then) as f64 / secs).round_ties_even());
            format!(r#"{{"rx":{},"tx":{}}}"#, per_second(rx, rx0), per_second(tx, tx0))
        },
    )
}

/// Everything received and sent so far over the real network adapters (not loopback, VPN tunnels
/// or virtual switches, which would count the same traffic twice).
fn traffic() -> Option<(u64, u64)> {
    const NOT_REAL: [&str; 7] = ["virtual", "hyper-v", "vmware", "virtualbox", "tap-", "vpn", "wireguard"];
    let flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER;
    let mut bytes = 16 * 1024u32;
    let mut memory: Vec<u64> = Vec::new(); // u64 so that it is aligned for the list
    let mut tries = 0;
    loop {
        memory.resize(bytes as usize / 8 + 1, 0);
        let error = unsafe { GetAdaptersAddresses(0, flags, None, Some(memory.as_mut_ptr().cast()), &mut bytes) };
        match error {
            0 => break,
            111 /* ERROR_BUFFER_OVERFLOW */ if tries < 4 => tries += 1,
            232 /* ERROR_NO_DATA */ => return Some((0, 0)),
            _ => return None,
        }
    }
    let (mut rx, mut tx) = (0, 0);
    let mut next = memory.as_ptr().cast::<IP_ADAPTER_ADDRESSES_LH>();
    while let Some(a) = unsafe { next.as_ref() } {
        next = a.Next;
        let name = unsafe { a.Description.to_string() }.unwrap_or_default().to_lowercase();
        if a.OperStatus != IfOperStatusUp
            || a.IfType == IF_TYPE_SOFTWARE_LOOPBACK
            || a.IfType == IF_TYPE_TUNNEL
            || NOT_REAL.iter().any(|n| name.contains(n))
        {
            continue;
        }
        let mut row = MIB_IF_ROW2 { InterfaceLuid: a.Luid, ..Default::default() };
        if unsafe { GetIfEntry2(&mut row) }.is_ok() {
            rx += row.InOctets;
            tx += row.OutOctets;
        }
    }
    Some((rx, tx))
}

// --------------------------------------------------------------------- disks

fn disks() -> Vec<String> {
    const FIXED: u32 = 3;
    let letters = unsafe { GetLogicalDrives() };
    (0..26u8)
        .filter(|i| letters & (1 << i) != 0)
        .filter_map(|i| {
            let name = format!("{}:", (b'A' + i) as char);
            let root = win::wide(&format!("{name}\\"));
            let root = PCWSTR(root.as_ptr());
            let (mut label, mut free, mut total) = ([0; 64], 0, 0);
            unsafe {
                if GetDriveTypeW(root) != FIXED || GetVolumeInformationW(root, Some(&mut label), None, None, None, None).is_err() {
                    return None;
                }
                GetDiskFreeSpaceExW(root, Some(&mut free), Some(&mut total), None).ok()?;
            }
            Some(format!(r#"{{"name":"{name}","label":{},"total":{total},"free":{free}}}"#, json::string(&win::text(&label))))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{thread::sleep, time::Duration};

    #[test]
    fn gpu_counters_for_other_cards() {
        let mut e = Engines::open().expect("Windows 10 and 11 have the GPU Engine counters");
        e.read();
        sleep(Duration::from_millis(1100));
        let used = e.read().unwrap();
        assert!((0.0..=100.0).contains(&used));
        println!("3D engines: {used:.1}%, card: {}", card_name());
        assert!(!card_name().is_empty());
    }

    #[test]
    fn network_and_disks() {
        let mut last = None;
        assert_eq!(speed(&mut last), "null");
        sleep(Duration::from_millis(300));
        assert!(speed(&mut last).starts_with(r#"{"rx":"#));
        assert!(disks().iter().any(|d| d.starts_with(r#"{"name":"C:""#)));
    }
}
