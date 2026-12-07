use anchor_lang::prelude::*;

// Events let indexers follow the program without parsing account data.

#[event]
pub struct PeriodOpened {
    pub period: Pubkey,
    pub config_hash: [u8; 32],
    pub prereg_hash: [u8; 32],
    pub start_t: i64,
    pub official: bool,
}

#[event]
pub struct EntrantRegistered {
    pub entrant: Pubkey,
    pub authority: Pubkey,
    pub name: [u8; 32],
}

#[event]
pub struct Sealed {
    pub seal: Pubkey,
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub commitment: [u8; 32],
}

#[event]
pub struct Settled {
    pub settlement: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub outcomes_hash: [u8; 32],
}

#[event]
pub struct RoundOpened {
    pub round: Pubkey,
    pub t: i64,
    pub n: u8,
    pub universe_hash: [u8; 32],
}

#[event]
pub struct OutcomesPosted {
    pub outcomes: Pubkey,
    pub t: i64,
    pub up_mask: u16,
    pub void_mask: u16,
    pub candles_hash: [u8; 32],
}

#[event]
pub struct ScorecardOpened {
    pub scorecard: Pubkey,
    pub period: Pubkey,
    pub entrant: Pubkey,
}

#[event]
pub struct Revealed {
    pub entry: Pubkey,
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub scored: u8,
    pub brier_hour: u32,
    pub monkeys_worse_hour: u16,
}

#[event]
pub struct Forfeited {
    pub entry: Pubkey,
    pub entrant: Pubkey,
    pub period: Pubkey,
    pub t: i64,
    pub missed_calls: u8,
}
