//! Where the PC is, from Windows' own location service. Only when you press Detect.
use crate::json;
use crate::util::{describe, send, wait};
use windows::core::Result;
use windows::Devices::Geolocation::{GeolocationAccessStatus, Geolocator, PositionAccuracy};
use windows_time::TimeSpan;

pub fn locate() {
    let message = match find() {
        Ok(Some((lat, lon, accuracy))) => {
            format!(r#"{{"type":"location","ok":true,"lat":{},"lon":{},"acc":{}}}"#, json::number(lat), json::number(lon), json::number(accuracy))
        }
        Ok(None) => failed("Location access is off. Turn it on in Settings > Privacy & security > Location."),
        Err(e) => failed(&describe(&e)),
    };
    send(message);
}

fn failed(why: &str) -> String {
    format!(r#"{{"type":"location","ok":false,"error":{}}}"#, json::string(why))
}

/// Nothing if Windows' location setting is off.
fn find() -> Result<Option<(f64, f64, f64)>> {
    if wait(Geolocator::RequestAccessAsync()?, 15000)? != GeolocationAccessStatus::Allowed {
        return Ok(None);
    }
    let locator = Geolocator::new()?;
    locator.SetDesiredAccuracy(PositionAccuracy::Default)?;
    // One from the last half hour will do; otherwise look for up to 12 seconds.
    let seconds = |s: i64| TimeSpan { duration: s * 10_000_000 };
    let found = wait(locator.GetGeopositionAsyncWithAgeAndTimeout(seconds(30 * 60), seconds(12))?, 16000)?.Coordinate()?;
    let at = found.Point()?.Position()?;
    Ok(Some((at.Latitude, at.Longitude, found.Accuracy()?)))
}
