//! Questions about windows, processes and files that several parts ask.
use windows::core::{Owned, PCWSTR, PWSTR};
use windows::Win32::Foundation::{HWND, MAX_PATH};
use windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetWindowTextW, GetWindowThreadProcessId};

/// Text for Windows: UTF-16 with a zero at the end.
pub fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

/// Text from Windows: up to the first zero.
pub fn text(buffer: &[u16]) -> String {
    let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    String::from_utf16_lossy(&buffer[..end])
}

pub fn title(window: HWND) -> String {
    let mut buffer = [0; 160];
    unsafe { GetWindowTextW(window, &mut buffer) };
    text(&buffer).trim().into()
}

pub fn class(window: HWND) -> String {
    let mut buffer = [0; 128];
    unsafe { GetClassNameW(window, &mut buffer) };
    text(&buffer)
}

pub fn pid_of(window: HWND) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut pid)) };
    pid
}

/// The full path of a running program, or nothing if Windows won't say.
pub fn path_of(pid: u32) -> String {
    let mut buffer = vec![0u16; 1024];
    let mut size = buffer.len() as u32;
    unsafe {
        let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
        let process = Owned::new(process);
        if QueryFullProcessImageNameW(*process, PROCESS_NAME_WIN32, PWSTR(buffer.as_mut_ptr()), &mut size).is_err() {
            return String::new();
        }
    }
    String::from_utf16_lossy(&buffer[..size as usize])
}

/// "C:\Games\game.exe" -> "game"
pub fn stem(path: &str) -> &str {
    let name = path.rsplit(['\\', '/']).next().unwrap_or(path);
    name.rfind('.').map_or(name, |dot| &name[..dot])
}

/// The name of a program, like in Task Manager's details without ".exe".
pub fn name_of(pid: u32) -> Option<String> {
    let path = path_of(pid);
    if !path.is_empty() {
        return Some(stem(&path).into());
    }
    // Protected programs (some games' anti-cheat) don't tell their path, but the list has the name.
    unsafe {
        let list = Owned::new(CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?);
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(*list, &mut entry).is_ok();
        while more {
            if entry.th32ProcessID == pid {
                return Some(stem(&text(&entry.szExeFile)).into());
            }
            more = Process32NextW(*list, &mut entry).is_ok();
        }
    }
    None
}

/// What a program calls itself in its file's details.
#[derive(Default, Clone)]
pub struct About {
    pub product: String,
    pub description: String,
}

pub fn about(path: &str) -> About {
    let mut result = About::default();
    let file = wide(path);
    let file = PCWSTR(file.as_ptr());
    unsafe {
        let size = GetFileVersionInfoSizeW(file, None);
        if size == 0 {
            return result;
        }
        let mut data = vec![0u8; size as usize];
        if GetFileVersionInfoW(file, None, size, data.as_mut_ptr().cast()).is_err() {
            return result;
        }
        // The first language the file lists, then the usual ones.
        let mut languages = Vec::new();
        if let Some((p, bytes)) = query(&data, "\\VarFileInfo\\Translation") {
            if bytes >= 4 {
                let p = p.cast::<u16>();
                languages.push(format!("{:04X}{:04X}", p.read_unaligned(), p.add(1).read_unaligned()));
            }
        }
        languages.extend(["040904B0", "040904E4", "04090000"].map(String::from));
        for language in languages {
            let get = |what: &str| {
                let (p, chars) = query(&data, &format!("\\StringFileInfo\\{language}\\{what}"))?;
                Some(text(std::slice::from_raw_parts(p.cast::<u16>(), chars as usize)).trim().to_string())
            };
            result = About { product: get("ProductName").unwrap_or_default(), description: get("FileDescription").unwrap_or_default() };
            if !result.product.is_empty() || !result.description.is_empty() {
                break;
            }
        }
    }
    result
}

unsafe fn query(data: &[u8], what: &str) -> Option<(*const u8, u32)> {
    let what = wide(what);
    let (mut p, mut len) = (std::ptr::null_mut(), 0);
    let found = VerQueryValueW(data.as_ptr().cast(), PCWSTR(what.as_ptr()), &mut p, &mut len).as_bool();
    (found && !p.is_null() && len > 0).then_some((p.cast_const().cast(), len))
}

const _: () = assert!(MAX_PATH < 1024);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(stem(r"C:\Games\My.Game.exe"), "My.Game");
        assert_eq!(stem("System"), "System");
        assert_eq!(text(&wide("هلال")), "هلال");
    }

    #[test]
    fn windows_own_program() {
        let explorer = about(r"C:\Windows\explorer.exe");
        assert!(!explorer.description.is_empty() && !explorer.product.is_empty());
        assert!(about(r"C:\not\there.exe").description.is_empty());
        assert_eq!(name_of(std::process::id()).as_deref(), Some(stem(&path_of(std::process::id()))));
    }
}
