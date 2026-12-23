//! NFR-06 (plan F6, G8): the PIN lock. Only an Argon2id hash (PHC string with a
//! random salt) ever leaves this module; the frontend stores it in settings.pin_hash.
//! It is a screen lock, not encryption.
use argon2::{Argon2, PasswordHasher, PasswordVerifier, password_hash::phc::PasswordHash};

fn is_pin(pin: &str) -> bool {
    (4..=12).contains(&pin.len()) && pin.bytes().all(|b| b.is_ascii_digit())
}

pub fn hash(pin: &str) -> Result<String, String> {
    if !is_pin(pin) {
        return Err("invalid_pin".into());
    }
    let hash: PasswordHash = Argon2::default()
        .hash_password(pin.as_bytes())
        .map_err(|error| error.to_string())?;
    Ok(hash.to_string())
}

pub fn verify(pin: &str, hash: &str) -> bool {
    Argon2::default()
        .verify_password(pin.as_bytes(), hash)
        .is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_right_pin_passes_and_the_hash_hides_it() {
        let stored = hash("4826").expect("valid PIN");
        assert!(stored.starts_with("$argon2id$"), "{stored}");
        assert!(!stored.contains("4826"));
        assert!(verify("4826", &stored));
        assert!(!verify("4827", &stored));
        assert!(!verify("", &stored));
    }

    #[test]
    fn the_same_pin_has_a_different_hash_each_time() {
        assert_ne!(hash("4826"), hash("4826"));
    }

    #[test]
    fn a_pin_is_4_to_12_digits() {
        for bad in ["", "123", "1234567890123", "12a4", "12 4", "１２３４"] {
            assert!(hash(bad).is_err(), "{bad:?}");
        }
        assert!(hash("123456789012").is_ok());
    }

    #[test]
    fn a_broken_hash_never_unlocks() {
        assert!(!verify("4826", ""));
        assert!(!verify("4826", "4826"));
    }
}
