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

/// Monkeybench: teams seal a commitment for an hour before it starts, once per hour, from their
/// own wallet, then reveal it to be scored against 1,000 monkeys on CoinGecko outcomes. The admin
/// anchors periods, rounds, outcomes and settlements. Nothing can be edited or closed; only a
/// scorecard grows.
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

    /// Fixes hour t's tokens, pools and cost thresholds from CoinGecko before t. Admin only.
    pub fn open_round(
        ctx: Context<OpenRound>,
        t: i64,
        tokens: Vec<Pubkey>,
        pools: Vec<Pubkey>,
        cost: Vec<f64>,
        universe_hash: [u8; 32],
    ) -> Result<()> {
        instructions::open_round::handle_open_round(ctx, t, tokens, pools, cost, universe_hash)
    }

    /// Posts hour t's CoinGecko entry and exit prices after T+61′; the program decides what went up.
    /// Admin only.
    pub fn post_outcomes(
        ctx: Context<PostOutcomes>,
        t: i64,
        entry: Vec<f64>,
        exit: Vec<f64>,
        void_mask: u16,
        candles_hash: [u8; 32],
    ) -> Result<()> {
        instructions::post_outcomes::handle_post_outcomes(ctx, t, entry, exit, void_mask, candles_hash)
    }

    /// Opens a team's scorecard for a period. Anyone may pay for it; the house has none.
    pub fn open_scorecard(ctx: Context<OpenScorecard>) -> Result<()> {
        instructions::open_scorecard::handle_open_scorecard(ctx)
    }

    /// Reveals a sealed hour's calls and scores them against 1,000 monkeys. Anyone may send it.
    pub fn reveal(ctx: Context<TeamHour>, ps: Vec<u16>, salt: [u8; 32]) -> Result<()> {
        instructions::reveal::handle_reveal(ctx, ps, salt)
    }

    /// Counts a sealed hour that was not revealed in time as missed. Anyone may send it.
    pub fn forfeit(ctx: Context<TeamHour>) -> Result<()> {
        instructions::forfeit::handle_forfeit(ctx)
    }
}
