use anchor_lang::prelude::*;

/// A scoring period: the config and the pre-registration it runs under, anchored before it starts.
/// Never changed after it is opened.
#[account]
#[derive(InitSpace)]
pub struct Period {
    pub config_hash: [u8; 32],
    pub prereg_hash: [u8; 32],
    /// First hour of the period (UTC, on the hour).
    pub start_t: i64,
    pub official: bool,
    pub opened_at: i64,
    pub opened_slot: u64,
    pub bump: u8,
}

/// A team: one wallet. The house team is the entrant of ADMIN.
#[account]
#[derive(InitSpace)]
pub struct Entrant {
    pub authority: Pubkey,
    /// Printable ASCII, zero-padded.
    pub name: [u8; 32],
    pub created_at: i64,
    pub seal_count: u32,
    pub bump: u8,
}

/// One team's commitment for one hour. Its address holds the team and the hour but not the
/// period, so a team can seal an hour only once, whatever period it names.
#[account]
#[derive(InitSpace)]
pub struct Seal {
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub commitment: [u8; 32],
    pub sealed_at: i64,
    pub slot: u64,
    pub bump: u8,
}

/// The hash of an hour's settlement (outcomes and candle hashes), one per hour.
#[account]
#[derive(InitSpace)]
pub struct Settlement {
    pub period: Pubkey,
    pub t: i64,
    pub outcomes_hash: [u8; 32],
    pub settled_at: i64,
    pub bump: u8,
}

/// The tokens of hour `t`, picked from CoinGecko before the hour starts, in the order calls use.
/// Slots past `n` are zero.
#[account]
#[derive(InitSpace)]
pub struct Round {
    pub t: i64,
    pub n: u8,
    pub tokens: [Pubkey; 10],
    pub pools: [Pubkey; 10],
    /// Round-trip cost of a $100 trade in each pool: a token counts as up only above it.
    pub cost: [f64; 10],
    /// sha256 of the canonical JSON universe in the house batch record.
    pub universe_hash: [u8; 32],
    pub opened_at: i64,
    pub bump: u8,
}

/// Hour `t`'s prices from CoinGecko 1-minute candles. The program decides which tokens went up.
#[account]
#[derive(InitSpace)]
pub struct Outcomes {
    pub t: i64,
    pub n: u8,
    pub entry: [f64; 10],
    pub exit: [f64; 10],
    pub void_mask: u16,
    pub up_mask: u16,
    /// sha256 of the candle responses used, for audit.
    pub candles_hash: [u8; 32],
    pub posted_at: i64,
    pub bump: u8,
}

/// A team's revealed (or forfeited) hour. Never changed after it is written.
#[account]
#[derive(InitSpace)]
pub struct Entry {
    pub seal: Pubkey,
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub n: u8,
    pub ps: [u16; 10],
    pub forfeited: bool,
    /// Tokens scored; for a forfeit, the calls counted as missed.
    pub scored: u8,
    pub brier_hour: u32,
    pub monkeys_worse_hour: u16,
    pub monkeys_tied_hour: u16,
    pub at: i64,
    pub bump: u8,
}

/// A team's record in one period, kept by the program: the on-chain credential. Only reveal and
/// forfeit change it, and only by adding.
#[account(zero_copy)]
pub struct Scorecard {
    /// Each monkey's Brier sum over the same calls.
    pub monkey_totals: [u64; 1000],
    pub brier_sum: u64,
    pub first_t: i64,
    pub last_t: i64,
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub hours: u32,
    pub calls: u32,
    pub missed_hours: u32,
    pub missed_calls: u32,
    /// Monkeys whose total is worse than the team's, and those tied with it.
    pub monkeys_worse: u16,
    pub monkeys_tied: u16,
    pub bump: u8,
    pub _pad: [u8; 3],
}
