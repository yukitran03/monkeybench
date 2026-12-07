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
