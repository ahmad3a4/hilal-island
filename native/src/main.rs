//! HilalHelper: the native bridge for Hilal.
//!
//! Protocol (stdin/stdout, one message per line):
//!   in : tab-separated commands, e.g.  "toggle\t<sessionId>"  "pauseall"  "mute\t123,456"
//!   out: one JSON object per line, ASCII only (non-ASCII is \u-escaped).
#![windows_subsystem = "windows"] // no console window, and no console process next to it

mod bluetooth;
mod brightness;
mod calls;
mod clipboard;
mod foreground;
mod fps;
mod fullscreen;
mod hooks;
mod json;
mod keyboard;
mod location;
mod media;
mod mic;
mod muter;
mod quiet;
mod sony;
mod sound;
mod store;
mod system;
mod util;
mod win;

use std::io::BufRead;
use util::{log, send};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::Diagnostics::Debug::{SetErrorMode, SEM_FAILCRITICALERRORS};
use windows::Win32::UI::HiDpi::{SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2};

fn main() {
    unsafe {
        // Every other thread joins this one's apartment by itself.
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        // Measure windows and monitors in real pixels, so the fullscreen check is right on scaled displays.
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        // Never show a "no disk in the drive" box while looking at the disks.
        SetErrorMode(SEM_FAILCRITICALERRORS);
    }
    muter::recover_from_crash();
    quiet::recover();
    media::start();
    sound::start();
    mic::attach();
    bluetooth::start();
    fullscreen::start();
    send(r#"{"type":"ready"}"#);

    let mut input = std::io::stdin().lock();
    let mut line = Vec::new();
    loop {
        line.clear();
        match input.read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => break, // Hilal closed the pipe
            Ok(_) => {}
        }
        let text = String::from_utf8_lossy(&line);
        let text = text.trim();
        if text == "quit" {
            break;
        }
        if !text.is_empty() {
            if let Err(why) = handle(text) {
                log(format!("command failed: {text} -> {why}"));
            }
        }
    }

    // Never leave other apps muted or quiet, or a trace running.
    muter::unmute_all();
    quiet::give_back();
    fps::watch(false);
    std::process::exit(0);
}

type Outcome = Result<(), Box<dyn std::error::Error>>;

fn handle(line: &str) -> Outcome {
    let p: Vec<&str> = line.split('\t').collect();
    let arg = p.get(1).copied().unwrap_or("");
    let third = p.get(2).copied();
    let on = arg == "1";
    match p[0] {
        "ping" => send(r#"{"type":"pong"}"#),
        "refresh" => media::kick(),
        "toggle" | "play" | "pause" | "next" | "prev" => media::control(p[0], arg)?,
        "seek" => media::seek(arg, third.map_or(Ok(0.0), str::parse)?)?,
        "pauseall" => media::pause_all(),
        "resume" => media::resume(&p[1..]),
        "mute" => muter::mute_others(&arg.split(',').filter_map(|s| s.trim().parse().ok()).collect::<Vec<u32>>()),
        "unmute" => {
            muter::unmute_all();
            send(r#"{"type":"unmuted"}"#);
        }
        "locate" => util::spawn(location::locate),
        "storecheck" => util::spawn(store::check),
        "fgsave" => foreground::save(),
        "fgrestore" => foreground::restore(),
        "volget" => sound::send_master("query"),
        "vol" => sound::set_master(level(arg)?),
        "volmute" => sound::set_mute(on),
        "volstep" => sound::step(arg.parse()?, third.unwrap_or("key")),
        "volkeys" => hooks::volume_keys(on),
        "wheelzone" => hooks::wheel_zone(&p[1..])?,
        "mixer" => sound::send_mixer(true),
        "mixerwatch" => sound::watch(on),
        "appvol" => sound::set_app(arg.parse()?, level(third.unwrap_or("1"))?),
        "appmute" => sound::mute_app(arg.parse()?, third == Some("1")),
        "brightness" => brightness::query(),
        "setbrightness" => brightness::set(arg.parse()?),
        "sysmon" => system::watch(on),
        "fps" => fps::watch(on),
        "fpsprobe" => fps::probe(),
        "micget" => mic::report("query"),
        "micmute" => mic::set(on, third.unwrap_or("island")),
        "mictoggle" => mic::toggle(if arg.is_empty() { "key" } else { arg }),
        "callwatch" => calls::watch(on),
        "quietmusic" => calls::set_quiet_music(on),
        "kbdwatch" => keyboard::watch(on),
        "kbdget" => keyboard::report(),
        "clipwatch" => clipboard::watch(on),
        "devices" => util::spawn(|| bluetooth::refresh(true)),
        other => log(format!("unknown command: {other}")),
    }
    Ok(())
}

/// A volume from 0 to 1.
fn level(text: &str) -> Result<f32, std::num::ParseFloatError> {
    let v: f32 = text.parse()?;
    Ok(if v.is_nan() { 0.0 } else { v.clamp(0.0, 1.0) })
}
