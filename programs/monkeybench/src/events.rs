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
