pub const PERIOD_SEED: &[u8] = b"period";
pub const ENTRANT_SEED: &[u8] = b"entrant";
pub const SEAL_SEED: &[u8] = b"seal";
pub const SETTLE_SEED: &[u8] = b"settle";

pub const HOUR: i64 = 3600;
/// An hour can be settled once its exit candle (T+60′) has closed: T+61′.
pub const SETTLE_AFTER: i64 = 3660;
/// Longest entrant name in bytes.
pub const NAME_LEN: usize = 32;
