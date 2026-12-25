//! Laptop screens through WMI, external monitors through DDC/CI (most monitors support it).
use crate::util::{describe, lock, log, report, send, spawn};
use std::collections::BTreeMap;
use std::sync::Mutex;
use std::thread::sleep;
use std::time::{Duration, Instant};
use windows::core::{w, Error, Result, BOOL, BSTR, PCWSTR};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR, GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness,
    PHYSICAL_MONITOR,
};
use windows::Win32::Foundation::{E_FAIL, HANDLE, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};
use windows::Win32::System::Com::{
    CoCreateInstance, CoSetProxyBlanket, CLSCTX_INPROC_SERVER, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
};
use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::System::Wmi::{
    IEnumWbemClassObject, IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY, WBEM_FLAG_RETURN_IMMEDIATELY,
    WBEM_INFINITE,
};

#[derive(Clone, Copy, PartialEq)]
enum Method {
    Wmi,
    Ddc,
}

struct State {
    method: Option<Method>,
    current: Option<i32>,
    pending: Option<i32>,
    working: bool,
    last_set: Option<(i32, Instant)>,
    watching: bool,
}

static STATE: Mutex<State> = Mutex::new(State { method: None, current: None, pending: None, working: false, last_set: None, watching: false });

pub fn query() {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    spawn(|| {
        let _one = lock(&ONE_AT_A_TIME);
        let mut found = None;
        if lock(&STATE).method != Some(Method::Ddc) {
            found = wmi_get().ok().map(|level| (Method::Wmi, level));
        }
        if found.is_none() {
            found = ddc_get().map(|level| (Method::Ddc, level));
        }
        let watch = {
            let mut s = lock(&STATE);
            s.method = found.map(|f| f.0);
            if let Some((_, level)) = found {
                s.current = Some(level);
            }
            s.method == Some(Method::Wmi) && !std::mem::replace(&mut s.watching, true)
        };
        if watch {
            spawn(watch_wmi);
        }
        tell(found.map(|f| f.1), "query");
    });
}

fn tell(level: Option<i32>, source: &str) {
    let method = match lock(&STATE).method {
        Some(Method::Wmi) => "wmi",
        Some(Method::Ddc) => "ddc",
        None => "none",
    };
    send(format!(
        r#"{{"type":"brightness","supported":{},"level":{},"method":"{method}","source":"{source}"}}"#,
        level.is_some(),
        level.unwrap_or(0)
    ));
}

/// Monitors are slow (about 50 ms each), so only the newest value is applied.
pub fn set(level: i32) {
    let level = level.clamp(0, 100);
    {
        let mut s = lock(&STATE);
        s.pending = Some(level);
        s.current = Some(level);
        if std::mem::replace(&mut s.working, true) {
            return;
        }
    }
    spawn(|| loop {
        let (level, method) = {
            let mut s = lock(&STATE);
            let Some(next) = s.pending.take() else {
                s.working = false;
                return;
            };
            s.last_set = Some((next, Instant::now()));
            (next, s.method)
        };
        match method {
            Some(Method::Wmi) => {
                report("brightness", wmi_set(level));
            }
            Some(Method::Ddc) => ddc_set(level),
            None => {}
        }
    });
}

/// One scroll step: 5% brighter or darker.
pub fn step(dir: i32) {
    let level = {
        let s = lock(&STATE);
        let (Some(_), Some(now)) = (s.method, s.current) else { return };
        ((f64::from(now) / 5.0).round_ties_even() as i32 * 5 + 5 * dir).clamp(0, 100)
    };
    set(level);
    tell(Some(level), "wheel");
}

// ------------------------------------------------------------------- laptops

fn wmi() -> Result<IWbemServices> {
    unsafe {
        let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
        let none = BSTR::new();
        let services = locator.ConnectServer(&BSTR::from("ROOT\\WMI"), &none, &none, &none, 0, &none, None)?;
        CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            None,
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        )?;
        Ok(services)
    }
}

fn ask(services: &IWbemServices, query: &str) -> Result<IEnumWbemClassObject> {
    unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from(query), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None) }
}

/// The next answer, or nothing when there are no more.
fn next(answers: &IEnumWbemClassObject, timeout: i32) -> Result<Option<IWbemClassObject>> {
    let (mut found, mut count) = ([None], 0);
    unsafe { answers.Next(timeout, &mut found, &mut count).ok()? };
    Ok(found[0].take())
}

fn field(object: &IWbemClassObject, name: PCWSTR) -> Result<VARIANT> {
    let mut value = VARIANT::default();
    unsafe { object.Get(name, 0, &mut value, None, None)? };
    Ok(value)
}

fn wmi_get() -> Result<i32> {
    let answers = ask(&wmi()?, "SELECT CurrentBrightness FROM WmiMonitorBrightness")?;
    let screen = next(&answers, 5000)?.ok_or(E_FAIL)?;
    i32::try_from(&field(&screen, w!("CurrentBrightness"))?)
}

fn wmi_set(level: i32) -> Result<()> {
    let services = wmi()?;
    let method = BSTR::from("WmiSetBrightness");
    unsafe {
        let mut class = None;
        services.GetObject(&BSTR::from("WmiMonitorBrightnessMethods"), Default::default(), None, Some(&mut class), None)?;
        let mut wanted = None;
        class.ok_or(E_FAIL)?.GetMethod(&method, 0, &mut wanted, std::ptr::null_mut())?;
        let input = wanted.ok_or(E_FAIL)?.SpawnInstance(0)?;
        input.Put(w!("Timeout"), 0, &VARIANT::from(1i32), 0)?;
        input.Put(w!("Brightness"), 0, &VARIANT::from(level as u8), 0)?;
        let screens = ask(&services, "SELECT * FROM WmiMonitorBrightnessMethods")?;
        while let Some(screen) = next(&screens, 5000)? {
            let path = BSTR::try_from(&field(&screen, w!("__PATH"))?)?;
            services.ExecMethod(&path, &method, Default::default(), None, &input, None, None)?;
        }
    }
    Ok(())
}

/// Brightness keys on a laptop: show the change on the island.
fn watch_wmi() {
    let watched = (|| -> Result<()> {
        let services = wmi()?;
        let query = BSTR::from("SELECT * FROM WmiMonitorBrightnessEvent");
        let events =
            unsafe { services.ExecNotificationQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None)? };
        while let Some(event) = next(&events, WBEM_INFINITE)? {
            let level = i32::try_from(&field(&event, w!("Brightness"))?)?;
            let ours = {
                let mut s = lock(&STATE);
                s.current = Some(level);
                s.last_set.is_some_and(|(set, when)| set == level && when.elapsed() < Duration::from_secs(2))
            };
            tell(Some(level), if ours { "island" } else { "change" });
        }
        Ok(())
    })();
    log(format!("brightness watch ended: {}", watched.map_or_else(|e| describe(&e), |()| "no more events".into())));
    lock(&STATE).watching = false;
}

// --------------------------------------------------------- external monitors

const PATIENCE: Duration = Duration::from_secs(6);

/// A monitor: its screen, and its number on that screen (more than one when they are mirrored).
type Monitor = (usize, usize);

/// Lowest, current and highest brightness, in the monitor's own numbers.
type Range = (u32, u32, u32);

/// What each monitor last said.
static KNOWN: Mutex<BTreeMap<Monitor, Range>> = Mutex::new(BTreeMap::new());

fn each_monitor(mut visit: impl FnMut(Monitor, HANDLE)) {
    unsafe extern "system" fn collect(monitor: HMONITOR, _: HDC, _: *mut RECT, list: LPARAM) -> BOOL {
        (*(list.0 as *mut Vec<HMONITOR>)).push(monitor);
        true.into()
    }
    let mut screens: Vec<HMONITOR> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(collect), LPARAM(&raw mut screens as isize));
        for screen in screens {
            let mut count = 0;
            if GetNumberOfPhysicalMonitorsFromHMONITOR(screen, &mut count).is_err() || count == 0 {
                continue;
            }
            let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(screen, &mut monitors).is_err() {
                continue;
            }
            for (i, m) in monitors.iter().enumerate() {
                visit((screen.0 as usize, i), m.hPhysicalMonitor);
            }
            let _ = DestroyPhysicalMonitors(&monitors);
        }
    }
}

/// Some monitors are deaf for a second or two at a time, and then give garbled answers or none.
/// That is worth waiting for. Other problems mostly mean that the monitor doesn't take requests.
fn insist<T>(mut ask: impl FnMut() -> Result<T>) -> Result<T> {
    let deaf = |code: u32| matches!(code, 0xC026_2583 | 0xC026_2585..=0xC026_258B); // ERROR_GRAPHICS_I2C_ERROR_RECEIVING_DATA, ..._DDCCI_INVALID_...
    let start = Instant::now();
    let mut tries = 0;
    loop {
        let answer = ask();
        let Err(e) = &answer else { return answer };
        tries += 1;
        if start.elapsed() >= PATIENCE || (tries >= 3 && !deaf(e.code().0 as u32)) {
            return answer;
        }
        sleep(Duration::from_millis(60));
    }
}

/// What the monitor says, or else what it said before.
fn range(id: Monitor, monitor: HANDLE) -> Option<Range> {
    let answer = insist(|| {
        let (mut min, mut now, mut max) = (0, 0, 0);
        let ok = unsafe { GetMonitorBrightness(monitor, &mut min, &mut now, &mut max) } != 0;
        if ok {
            Ok((min, now, max))
        } else {
            Err(Error::from_thread())
        }
    });
    let mut known = lock(&KNOWN);
    if let Ok(range @ (min, _, max)) = answer {
        if max > min {
            known.insert(id, range);
        }
    }
    known.get(&id).copied()
}

fn ddc_get() -> Option<i32> {
    let mut found = None;
    each_monitor(|id, monitor| {
        if found.is_none() {
            found = range(id, monitor).map(percent);
        }
    });
    found
}

fn ddc_set(level: i32) {
    each_monitor(|id, monitor| {
        let known = lock(&KNOWN).get(&id).copied();
        let Some((min, _, max)) = known.or_else(|| range(id, monitor)) else { return };
        let value = value((min, max), level);
        let set = insist(|| if unsafe { SetMonitorBrightness(monitor, value) } != 0 { Ok(()) } else { Err(Error::from_thread()) });
        if set.is_ok() {
            lock(&KNOWN).insert(id, (min, value, max));
        }
    });
}

fn percent((min, now, max): Range) -> i32 {
    ((f64::from(now) - f64::from(min)) * 100.0 / f64::from(max - min)).round_ties_even() as i32
}

fn value((min, max): (u32, u32), percent: i32) -> u32 {
    (f64::from(min) + f64::from(max - min) * f64::from(percent) / 100.0).round_ties_even() as u32
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::core::HRESULT;

    #[test]
    fn percents() {
        assert_eq!([(0, 65, 100), (0, 128, 255), (10, 10, 90), (10, 90, 90)].map(percent), [65, 50, 0, 100]);
        assert_eq!([value((0, 100), 65), value((0, 255), 50), value((10, 90), 0), value((10, 90), 100)], [65, 128, 10, 90]);
    }

    #[test]
    fn deaf_monitors_are_worth_waiting_for() {
        let answers = |code: u32, bad: u32| {
            let mut asked = 0;
            let answer = insist(|| {
                asked += 1;
                if asked > bad {
                    Ok(asked)
                } else {
                    Err(HRESULT(code as i32).into())
                }
            });
            (answer.is_ok(), asked)
        };
        assert_eq!(answers(0xC026_2589, 12), (true, 13));
        assert_eq!(answers(0xC026_2583, 5), (true, 6));
        assert_eq!(answers(0xC026_2582, 12), (false, 3)); // nothing there
        assert_eq!(answers(0xC026_2582, 0), (true, 1));
    }
}
