//! Paired Bluetooth devices: connected or not, and their battery where Windows knows it
//! (headphones, most mice, keyboards and Xbox controllers). PlayStation controllers don't tell
//! Windows; their battery is read from the controller's own reports (see `sony`).
use crate::util::{describe, lock, log, report, send, spawn, wait, Ticker};
use crate::{json, sony};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use windows::core::{h, IInspectable, Interface, Result, HSTRING};
use windows::Devices::Enumeration::{DeviceInformation, DeviceInformationKind, DeviceWatcher};
use windows::Foundation::{IPropertyValue, PropertyType, TypedEventHandler};
use windows_collections::IIterable;

/// Paired devices, both classic Bluetooth and Low Energy.
const PAIRED: &HSTRING = h!(
    "(System.Devices.Aep.ProtocolId:=\"{e0cbf06c-cd8b-4647-bb8a-263b43f0f974}\" OR System.Devices.Aep.ProtocolId:=\"{bb7bb05e-5972-42b5-94fc-76eaa7084d49}\") AND System.Devices.Aep.IsPaired:=System.StructuredQueryType.Boolean#True"
);
const CONNECTED: &HSTRING = h!("System.Devices.Aep.IsConnected");
const CONTAINER: &HSTRING = h!("System.Devices.Aep.ContainerId");
const MAJOR: &HSTRING = h!("System.Devices.Aep.Bluetooth.Cod.Major");
const MINOR: &HSTRING = h!("System.Devices.Aep.Bluetooth.Cod.Minor");
const BATTERY: &HSTRING = h!("{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2"); // DEVPKEY_Bluetooth_Battery

struct Last {
    message: String,
    when: Option<Instant>,
}

static LAST: Mutex<Last> = Mutex::new(Last { message: String::new(), when: None });

pub fn start() {
    let watcher = watch();
    std::mem::forget(report("bluetooth watch", watcher)); // for as long as Hilal runs
                                                          // Battery levels change without any event, so look again every 30 seconds.
    std::mem::forget(Ticker::start(1500, 30000, |_| refresh(false)));
}

fn watch() -> Result<DeviceWatcher> {
    let watcher = DeviceInformation::CreateWatcherWithKindAqsFilterAndAdditionalProperties(
        PAIRED,
        &names(&[CONNECTED]),
        DeviceInformationKind::AssociationEndpoint,
    )?;
    watcher.Added(&TypedEventHandler::new(|_, _| {
        soon();
        Ok(())
    }))?;
    watcher.Updated(&TypedEventHandler::new(|_, _| {
        soon();
        Ok(())
    }))?;
    watcher.Removed(&TypedEventHandler::new(|_, _| {
        soon();
        Ok(())
    }))?;
    watcher.Start()?;
    Ok(watcher)
}

fn names(list: &[&HSTRING]) -> IIterable<HSTRING> {
    list.iter().map(|&n| n.clone()).collect::<Vec<_>>().into()
}

/// Something connected or disconnected: look shortly after (several events arrive together), and
/// never more often than every 5 seconds, however chatty a device is.
fn soon() {
    static PENDING: AtomicBool = AtomicBool::new(false);
    if PENDING.swap(true, Relaxed) {
        return;
    }
    spawn(|| {
        let since = lock(&LAST).when.map_or(Duration::MAX, |w| w.elapsed());
        std::thread::sleep(Duration::from_secs(5).saturating_sub(since).max(Duration::from_millis(1200)));
        PENDING.store(false, Relaxed);
        refresh(false);
    });
}

pub fn refresh(force: bool) {
    let mut last = lock(&LAST);
    last.when = Some(Instant::now());
    match list() {
        Ok(message) => {
            if force || message != last.message {
                last.message.clone_from(&message);
                send(message);
            }
        }
        Err(e) => log(format!("bluetooth: {}", describe(&e))),
    }
}

fn list() -> Result<String> {
    let wanted = names(&[CONNECTED, CONTAINER, MAJOR, MINOR]);
    let found = wait(
        DeviceInformation::FindAllAsyncWithKindAqsFilterAndAdditionalProperties(PAIRED, &wanted, DeviceInformationKind::AssociationEndpoint)?,
        8000,
    )?;
    let mut playstation = None;
    let mut seen = HashSet::new();
    let mut parts = Vec::new();
    for device in found {
        let container = container_of(&device, CONTAINER);
        let id = match &container {
            Some(c) => c.clone(),
            None => device.Id()?.to_string_lossy(),
        };
        if !seen.insert(id.clone()) {
            continue; // classic + LE entries of the same device
        }
        let connected = value(&device, CONNECTED).and_then(|v| v.GetBoolean().ok()).unwrap_or(false);
        let (mut battery, mut charging) = (None, false);
        if let (true, Some(container)) = (connected, &container) {
            battery = battery_of(container);
            let pads = playstation.get_or_insert_with(sony::batteries);
            if let Some(pad) = pads.iter().find(|p| p.container == *container) {
                (battery, charging) = (Some(pad.percent.into()), pad.charging);
            }
        }
        parts.push(format!(
            r#"{{"id":{},"name":{},"connected":{connected},"battery":{},"charging":{charging},"major":{},"minor":{}}}"#,
            json::string(&id),
            json::string(&device.Name()?.to_string_lossy()),
            json::maybe(battery),
            json::maybe(value(&device, MAJOR).and_then(number)),
            json::maybe(value(&device, MINOR).and_then(number))
        ));
    }
    Ok(format!(r#"{{"type":"devices","list":[{}]}}"#, parts.join(",")))
}

fn value(device: &DeviceInformation, name: &HSTRING) -> Option<IPropertyValue> {
    let v: IInspectable = device.Properties().ok()?.Lookup(name).ok()?;
    v.cast().ok()
}

fn number(v: IPropertyValue) -> Option<i64> {
    match v.Type().ok()? {
        PropertyType::UInt8 => v.GetUInt8().ok().map(Into::into),
        PropertyType::Int16 => v.GetInt16().ok().map(Into::into),
        PropertyType::UInt16 => v.GetUInt16().ok().map(Into::into),
        PropertyType::Int32 => v.GetInt32().ok().map(Into::into),
        PropertyType::UInt32 => v.GetUInt32().ok().map(Into::into),
        PropertyType::Int64 => v.GetInt64().ok(),
        _ => None,
    }
}

/// The id that all parts of one physical device share, in small letters and without braces.
pub fn container_of(device: &DeviceInformation, name: &HSTRING) -> Option<String> {
    let v = value(device, name)?;
    let id = v.GetGuid().map(|g| format!("{g:?}")).or_else(|_| v.GetString().map(|s| s.to_string_lossy())).ok()?;
    Some(id.trim_matches(['{', '}']).to_lowercase())
}

/// The battery lives on one of the device's nodes (the hands-free one for headphones, the HID or
/// LE node for other devices); take the first that has it.
fn battery_of(container: &str) -> Option<i64> {
    let query = HSTRING::from(format!("System.Devices.ContainerId:=\"{{{container}}}\""));
    let nodes = DeviceInformation::FindAllAsyncWithKindAqsFilterAndAdditionalProperties(&query, &names(&[BATTERY]), DeviceInformationKind::Device);
    wait(nodes.ok()?, 5000).ok()?.into_iter().find_map(|node| value(&node, BATTERY).and_then(number))
}
