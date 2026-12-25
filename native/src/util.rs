//! Shared by all parts: sending messages, timers and waiting for Windows' async calls.
use std::io::Write;
use std::sync::mpsc::{sync_channel, RecvTimeoutError};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};
use windows::core::{Error, Result, RuntimeType};
use windows::Win32::Foundation::ERROR_TIMEOUT;
use windows_future::{AsyncOperationCompletedHandler, IAsyncOperation};

/// Sends one line of JSON to Hilal. If Hilal is gone this does nothing: its end of stdin closes
/// too, and that ends the program properly.
pub fn send(json: impl Into<String>) {
    let mut line: String = json.into();
    line.push('\n');
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(line.as_bytes());
    let _ = out.flush();
}

pub fn log(message: impl AsRef<str>) {
    send(format!(r#"{{"type":"log","msg":{}}}"#, crate::json::string(message.as_ref())));
}

/// Writes a problem to Hilal's log, and goes on.
pub fn report<T>(what: &str, result: Result<T>) -> Option<T> {
    result.map_err(|e| log(format!("{what}: {}", describe(&e)))).ok()
}

pub fn describe(e: &Error) -> String {
    let text = e.message();
    if text.is_empty() {
        format!("0x{:08X}", e.code().0)
    } else {
        text
    }
}

pub fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// For work that must not hold up the caller.
pub fn spawn(work: impl FnOnce() + Send + 'static) {
    let _ = thread::Builder::new().spawn(work);
}

/// Waits for one of Windows' async operations, but not forever.
pub fn wait<T: RuntimeType + 'static>(op: IAsyncOperation<T>, timeout_ms: u64) -> Result<T> {
    let (done, finished) = sync_channel(1);
    op.SetCompleted(&AsyncOperationCompletedHandler::new(move |_, _| {
        let _ = done.try_send(());
        Ok(())
    }))?;
    match finished.recv_timeout(Duration::from_millis(timeout_ms)) {
        Ok(()) => op.GetResults(), // also gives the error if it failed
        Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => {
            let _ = op.Cancel();
            Err(Error::new(ERROR_TIMEOUT.to_hresult(), "operation timed out"))
        }
    }
}

/// Whether a `Ticker` is still wanted. Check it after waiting for a lock.
#[derive(Clone)]
pub struct Alive(Arc<(Mutex<bool>, Condvar)>);

impl Alive {
    pub fn get(&self) -> bool {
        *lock(&self.0 .0)
    }

    /// Sleeps until `when`; false if the ticker was stopped.
    fn sleep_until(&self, when: Instant) -> bool {
        let mut alive = lock(&self.0 .0);
        while *alive {
            let left = when.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return true;
            }
            alive = self.0 .1.wait_timeout(alive, left).unwrap_or_else(|e| e.into_inner()).0;
        }
        false
    }
}

/// Does something again and again on its own thread, until it is dropped.
pub struct Ticker(Alive);

impl Ticker {
    pub fn start(first_ms: u64, every_ms: u64, mut tick: impl FnMut(&Alive) + Send + 'static) -> Ticker {
        let alive = Alive(Arc::new((Mutex::new(true), Condvar::new())));
        let mine = alive.clone();
        spawn(move || {
            let mut next = Instant::now() + Duration::from_millis(first_ms);
            while mine.sleep_until(next) {
                tick(&mine);
                next = (next + Duration::from_millis(every_ms)).max(Instant::now());
            }
        });
        Ticker(alive)
    }
}

impl Drop for Ticker {
    fn drop(&mut self) {
        *lock(&self.0 .0 .0) = false;
        self.0 .0 .1.notify_all();
    }
}
