use anchor_lang::prelude::*;

pub mod arena;
pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;

pub use constants::*;
pub use error::MonkeybenchError;
pub use instructions::*;
pub use state::*;

declare_id!("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");

/// The committer wallet. It opens periods, settles hours, and its entrant is the house team.
#[cfg(not(feature = "local-test"))]
pub const ADMIN: Pubkey = pubkey!("2CLmCLbpvFqGYTxd9Dkv3CAEjwSJNu2qzWGzed2uHvRr");

/// LiteSVM tests sign as admin with the keypair whose 32-byte seed is `[7; 32]`.
#[cfg(feature = "local-test")]
pub const ADMIN: Pubkey = pubkey!("GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB");

/// Monkeybench Seal: teams seal a commitment for an hour before it starts, once per hour, from
/// their own wallet; the admin anchors periods and settlements. Nothing can be edited or closed.
#[program]
pub mod monkeybench {
    use super::*;

    /// Anchors a period's config and pre-registration before its first hour. Admin only.
    pub fn open_period(
        ctx: Context<OpenPeriod>,
        config_hash: [u8; 32],
        prereg_hash: [u8; 32],
        start_t: i64,
        official: bool,
    ) -> Result<()> {
        instructions::open_period::handle_open_period(ctx, config_hash, prereg_hash, start_t, official)
    }

    /// Registers the signing wallet as a team.
    pub fn register_entrant(ctx: Context<RegisterEntrant>, name: String) -> Result<()> {
        instructions::register_entrant::handle_register_entrant(ctx, name)
    }

    /// Seals a team's commitment for the hour starting at `t`, before `t`.
    pub fn seal(ctx: Context<SealHour>, t: i64, commitment: [u8; 32]) -> Result<()> {
        instructions::seal::handle_seal(ctx, t, commitment)
    }

    /// Anchors an hour's settlement hash after its exit candle closes. Admin only.
    pub fn settle(ctx: Context<SettleHour>, t: i64, outcomes_hash: [u8; 32]) -> Result<()> {
        instructions::settle::handle_settle(ctx, t, outcomes_hash)
    }
}
