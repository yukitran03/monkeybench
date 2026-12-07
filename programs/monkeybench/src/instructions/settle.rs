use anchor_lang::prelude::*;

use crate::{
    constants::{ENTRANT_SEED, SEAL_SEED, SETTLE_AFTER, SETTLE_SEED},
    error::MonkeybenchError,
    events::Settled,
    state::{Entrant, Seal, Settlement},
    ADMIN,
};

#[derive(Accounts)]
#[instruction(t: i64)]
pub struct SettleHour<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + Settlement::INIT_SPACE,
        seeds = [SETTLE_SEED, &t.to_le_bytes()],
        bump
    )]
    pub settlement: Account<'info, Settlement>,
    #[account(seeds = [ENTRANT_SEED, ADMIN.as_ref()], bump = house_entrant.bump)]
    pub house_entrant: Account<'info, Entrant>,
    /// Only an hour the house sealed can be settled.
    #[account(
        seeds = [SEAL_SEED, house_entrant.key().as_ref(), &t.to_le_bytes()],
        bump = house_seal.bump
    )]
    pub house_seal: Account<'info, Seal>,
    #[account(mut, address = ADMIN @ MonkeybenchError::Unauthorized)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Anchors the hash of an hour's settlement once its exit candle has closed. It belongs to the
/// period named in the house seal.
pub fn handle_settle(ctx: Context<SettleHour>, t: i64, outcomes_hash: [u8; 32]) -> Result<()> {
    let clock = Clock::get()?;
    require!(
        clock.unix_timestamp >= t.saturating_add(SETTLE_AFTER),
        MonkeybenchError::TooEarlyToSettle
    );

    let key = ctx.accounts.settlement.key();
    let period = ctx.accounts.house_seal.period;
    let settlement = &mut ctx.accounts.settlement;
    settlement.period = period;
    settlement.t = t;
    settlement.outcomes_hash = outcomes_hash;
    settlement.settled_at = clock.unix_timestamp;
    settlement.bump = ctx.bumps.settlement;

    emit!(Settled {
        settlement: key,
        period,
        t,
        outcomes_hash,
    });
    Ok(())
}
