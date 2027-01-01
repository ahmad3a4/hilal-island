//! Whether the Microsoft Store has a newer Hilal. Windows only answers the version that came from
//! there, because it asks about the app this program belongs to.
use crate::json;
use crate::util::{describe, send, wait};
use windows::core::Result;
use windows::Services::Store::StoreContext;

pub fn check() {
    send(match updates() {
        Ok(count) => format!(r#"{{"type":"storeupdate","ok":true,"available":{}}}"#, count > 0),
        Err(e) => format!(r#"{{"type":"storeupdate","ok":false,"error":{}}}"#, json::string(&describe(&e))),
    });
}

fn updates() -> Result<u32> {
    wait(StoreContext::GetDefault()?.GetAppAndOptionalStorePackageUpdatesAsync()?, 45_000)?.Size()
}
