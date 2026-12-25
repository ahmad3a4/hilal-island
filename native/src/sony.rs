//! PlayStation controllers (DualShock 4, DualSense) report their battery only inside their input
//! reports. We read one report, without changing anything on the controller: over USB the battery
//! is always there; over Bluetooth only when another app (Steam, for example) has already switched
//! the controller to its full reports.
use crate::bluetooth::container_of;
use crate::util::wait;
use crate::win;
use windows::core::{h, Owned, HSTRING, PCWSTR};
use windows::Devices::Enumeration::{DeviceInformation, DeviceInformationKind};
use windows::Win32::Devices::DeviceAndDriverInstallation::{
    SetupDiDestroyDeviceInfoList, SetupDiEnumDeviceInterfaces, SetupDiGetClassDevsW, SetupDiGetDeviceInterfaceDetailW, DIGCF_DEVICEINTERFACE,
    DIGCF_PRESENT, HDEVINFO, SP_DEVICE_INTERFACE_DATA, SP_DEVICE_INTERFACE_DETAIL_DATA_W,
};
use windows::Win32::Devices::HumanInterfaceDevice::{HidD_GetAttributes, HidD_GetHidGuid, HIDD_ATTRIBUTES};
use windows::Win32::Foundation::{GetLastError, ERROR_IO_PENDING, GENERIC_READ, HANDLE, WAIT_OBJECT_0};
use windows::Win32::Storage::FileSystem::{CreateFileW, ReadFile, FILE_FLAG_OVERLAPPED, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING};
use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject};
use windows::Win32::System::IO::{CancelIo, GetOverlappedResult, OVERLAPPED};

const SONY: u16 = 0x054C;
const DUALSHOCK_4: [u16; 3] = [0x05C4, 0x09CC, 0x0BA0];
const DUALSENSE: [u16; 2] = [0x0CE6, 0x0DF2];

pub struct Battery {
    pub container: String,
    pub percent: u8,
    pub charging: bool,
}

pub fn batteries() -> Vec<Battery> {
    controllers().iter().filter_map(|path| read(path)).collect()
}

/// The device paths of everything from Sony that sends reports.
fn controllers() -> Vec<String> {
    let mut paths = Vec::new();
    unsafe {
        let hid = HidD_GetHidGuid();
        let Ok(all) = SetupDiGetClassDevsW(Some(&hid), None, None, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE) else { return paths };
        for i in 0.. {
            let mut one = SP_DEVICE_INTERFACE_DATA { cbSize: size_of::<SP_DEVICE_INTERFACE_DATA>() as u32, ..Default::default() };
            if SetupDiEnumDeviceInterfaces(all, None, &hid, i, &mut one).is_err() {
                break;
            }
            paths.extend(path_of(all, &one).filter(|p| p.to_ascii_lowercase().contains("054c")));
        }
        let _ = SetupDiDestroyDeviceInfoList(all);
    }
    paths
}

unsafe fn path_of(all: HDEVINFO, one: &SP_DEVICE_INTERFACE_DATA) -> Option<String> {
    let mut size = 0;
    let _ = SetupDiGetDeviceInterfaceDetailW(all, one, None, 0, Some(&mut size), None);
    if (size as usize) < size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() {
        return None;
    }
    let mut memory = vec![0u32; (size as usize).div_ceil(4)]; // a size, then the path
    let detail = memory.as_mut_ptr().cast::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>();
    (*detail).cbSize = size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() as u32;
    SetupDiGetDeviceInterfaceDetailW(all, one, Some(detail), size, None, None).ok()?;
    let path = memory.as_ptr().cast::<u16>().add(2);
    Some(win::text(std::slice::from_raw_parts(path, size as usize / 2 - 2)))
}

fn read(path: &str) -> Option<Battery> {
    let file = win::wide(path);
    let (dualshock, report) = unsafe {
        // Only asks to read, and shares the controller with everyone else.
        let share = FILE_SHARE_READ | FILE_SHARE_WRITE;
        let device = Owned::new(CreateFileW(PCWSTR(file.as_ptr()), GENERIC_READ.0, share, None, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, None).ok()?);
        let mut about = HIDD_ATTRIBUTES { Size: size_of::<HIDD_ATTRIBUTES>() as u32, ..Default::default() };
        if HidD_GetAttributes(*device, &mut about) == 0 || about.VendorID != SONY {
            return None;
        }
        let dualshock = DUALSHOCK_4.contains(&about.ProductID);
        if !dualshock && !DUALSENSE.contains(&about.ProductID) {
            return None;
        }
        (dualshock, next_report(*device, 600)?)
    };
    // Bluetooth HID paths carry the HID service id (00001124-...); USB ones don't.
    let bluetooth = path.contains("00001124");
    let (percent, charging) = parse(&report, dualshock, bluetooth)?;
    let wanted = vec![HSTRING::from("System.Devices.ContainerId")];
    let device = DeviceInformation::CreateFromIdAsyncWithKindAndAdditionalProperties(
        &path.into(),
        &windows_collections::IIterable::from(wanted),
        DeviceInformationKind::DeviceInterface,
    );
    let container = container_of(&wait(device.ok()?, 3000).ok()?, h!("System.Devices.ContainerId"))?;
    Some(Battery { container, percent, charging })
}

unsafe fn next_report(device: HANDLE, timeout_ms: u32) -> Option<Vec<u8>> {
    let mut buffer = vec![0; 600];
    let mut size = 0;
    let arrived = Owned::new(CreateEventW(None, true, false, None).ok()?);
    let mut waiting = OVERLAPPED { hEvent: *arrived, ..Default::default() };
    if ReadFile(device, Some(&mut buffer), None, Some(&mut waiting)).is_err() {
        if GetLastError() != ERROR_IO_PENDING {
            return None;
        }
        if WaitForSingleObject(*arrived, timeout_ms) != WAIT_OBJECT_0 {
            let _ = CancelIo(device);
            let _ = GetOverlappedResult(device, &waiting, &mut size, true); // until Windows lets go of the buffer
            return None;
        }
    }
    GetOverlappedResult(device, &waiting, &mut size, false).ok()?;
    buffer.truncate(size as usize);
    Some(buffer)
}

/// Percent and charging, from the report layouts documented by the Linux hid-playstation and
/// DS4Windows code.
fn parse(report: &[u8], dualshock: bool, bluetooth: bool) -> Option<(u8, bool)> {
    let at = match (dualshock, bluetooth, report.first()?) {
        (true, false, 0x01) if report.len() >= 64 => 30,
        (true, true, 0x11) if report.len() >= 78 => 32, // full reports; the basic ones have no battery
        (false, false, 0x01) if report.len() >= 64 => 53,
        (false, true, 0x31) if report.len() >= 78 => 54,
        _ => return None,
    };
    let (low, high) = (report[at] & 0x0F, report[at] >> 4);
    Some(if dualshock {
        (if low < 10 { low * 10 + 5 } else { 100 }, high & 1 != 0 && low < 10)
    } else {
        (if high == 2 { 100 } else { (low * 10 + 5).min(100) }, high == 1)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn batteries_from_reports() {
        let report = |id: u8, len: usize, at: usize, value: u8| {
            let mut r = vec![0; len];
            r[0] = id;
            r[at] = value;
            r
        };
        // DualShock 4: USB with a cable, full, and Bluetooth
        assert_eq!(parse(&report(0x01, 64, 30, 0x15), true, false), Some((55, true)));
        assert_eq!(parse(&report(0x01, 64, 30, 0x1B), true, false), Some((100, false)));
        assert_eq!(parse(&report(0x11, 78, 32, 0x03), true, true), Some((35, false)));
        assert_eq!(parse(&report(0x01, 10, 5, 0x03), true, true), None);
        // DualSense: charging, full, on battery
        assert_eq!(parse(&report(0x01, 64, 53, 0x14), false, false), Some((45, true)));
        assert_eq!(parse(&report(0x01, 64, 53, 0x2A), false, false), Some((100, false)));
        assert_eq!(parse(&report(0x31, 78, 54, 0x0A), false, true), Some((100, false)));
        assert_eq!(parse(&[], false, true), None);
    }

    #[test]
    fn looking_for_controllers_is_harmless() {
        println!("{} from Sony", controllers().len());
        batteries();
    }
}
