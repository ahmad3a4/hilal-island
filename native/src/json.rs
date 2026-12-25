//! Just enough JSON to write our messages.
use std::fmt::Write;

/// A string in quotes, with everything outside ASCII escaped.
pub fn string(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for unit in s.encode_utf16() {
        match unit {
            0x22 => out.push_str("\\\""),
            0x5c => out.push_str("\\\\"),
            0x0a => out.push_str("\\n"),
            0x0d => out.push_str("\\r"),
            0x09 => out.push_str("\\t"),
            0x20..=0x7e => out.push(unit as u8 as char),
            _ => {
                let _ = write!(out, "\\u{unit:04x}");
            }
        }
    }
    out.push('"');
    out
}

pub fn optional(s: Option<&str>) -> String {
    s.map_or_else(|| "null".into(), string)
}

/// At most six decimals, and no zeros at the end.
pub fn number(d: f64) -> String {
    if !d.is_finite() {
        return "0".into();
    }
    let text = format!("{d:.6}");
    let text = text.trim_end_matches('0').trim_end_matches('.');
    if text == "-0" {
        "0".into()
    } else {
        text.into()
    }
}

/// A volume or level: three decimals are plenty.
pub fn level(v: f32) -> String {
    number((f64::from(v) * 1000.0).round_ties_even() / 1000.0)
}

/// Any number that may be missing.
pub fn maybe<T: ToString>(v: Option<T>) -> String {
    v.map_or_else(|| "null".into(), |v| v.to_string())
}

pub fn base64(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = u32::from(b[0]) << 16 | u32::from(b[1]) << 8 | u32::from(b[2]);
        for i in 0..4 {
            out.push(if i <= chunk.len() { DIGITS[(n >> (18 - 6 * i)) as usize & 63] as char } else { '=' });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strings_are_escaped() {
        assert_eq!(string("a\"b\\c\n\t\r"), r#""a\"b\\c\n\t\r""#);
        assert_eq!(string("هلال 🌙\u{1}\u{7f}"), "\"\\u0647\\u0644\\u0627\\u0644 \\ud83c\\udf19\\u0001\\u007f\"");
        assert_eq!(optional(None), "null");
    }

    #[test]
    fn numbers_are_short() {
        for (n, text) in [
            (0.0, "0"),
            (-0.0, "0"),
            (100.0, "100"),
            (0.82, "0.82"),
            (1.5, "1.5"),
            (-7.25, "-7.25"),
            (213.0409999, "213.041"),
            (f64::NAN, "0"),
            (-1e-9, "0"),
        ] {
            assert_eq!(number(n), text);
        }
        assert_eq!(level(0.8199999), "0.82");
    }

    #[test]
    fn base64_pads() {
        for (plain, text) in [("", ""), ("f", "Zg=="), ("fo", "Zm8="), ("foo", "Zm9v"), ("foobar", "Zm9vYmFy")] {
            assert_eq!(base64(plain.as_bytes()), text);
        }
        assert_eq!(base64(&[0xff, 0xfe, 0xfd]), "//79");
    }
}
