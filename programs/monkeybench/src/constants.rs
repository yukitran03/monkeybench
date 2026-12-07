pub const PERIOD_SEED: &[u8] = b"period";
pub const ENTRANT_SEED: &[u8] = b"entrant";
pub const SEAL_SEED: &[u8] = b"seal";
pub const SETTLE_SEED: &[u8] = b"settle";

pub const HOUR: i64 = 3600;
/// An hour can be settled once its exit candle (T+60′) has closed: T+61′.
pub const SETTLE_AFTER: i64 = 3660;
/// Longest entrant name in bytes.
pub const NAME_LEN: usize = 32;

// Arena.
pub const ROUND_SEED: &[u8] = b"round";
pub const OUTCOMES_SEED: &[u8] = b"outcomes";
pub const ENTRY_SEED: &[u8] = b"entry";
pub const SCORECARD_SEED: &[u8] = b"scorecard";
/// Most tokens in an hour.
pub const MAX_TOKENS: usize = 10;
/// Probabilities are basis points.
pub const P_MAX: u16 = 10_000;
pub const MONKEYS: usize = 1000;
/// A team has a day after the outcomes are posted to reveal; after that anyone may forfeit it.
pub const REVEAL_WINDOW: i64 = 86_400;
pub const ENTRY_TAG: &[u8] = b"mb1:entry:v1";
pub const MONKEY_TAG: &[u8] = b"mb1:monkeys:v1";
