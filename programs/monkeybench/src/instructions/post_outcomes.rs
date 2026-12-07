use anchor_lang::prelude::*;

use crate::{
    arena,
    constants::{OUTCOMES_SEED, ROUND_SEED, SETTLE_AFTER},
    error::MonkeybenchError,
    events::OutcomesPosted,
    state::{Outcomes, Round},
    ADMIN,
};

#[derive(Accounts)]
#[instruction(t: i64)]
pub struct PostOutcomes<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + Outcomes::INIT_SPACE,
        seeds = [OUTCOMES_SEED, &t.to_le_bytes()],
        bump
    )]
    pub outcomes: Box<Account<'info, Outcomes>>,
    #[account(seeds = [ROUND_SEED, &t.to_le_bytes()], bump = round.bump)]
    pub round: Box<Account<'info, Round>>,
    #[account(mut, address = ADMIN @ MonkeybenchError::Unauthorized)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Posts hour `t`'s entry and exit prices from CoinGecko once the exit candle has closed. The
/// program, not the poster, decides which tokens went up, from the round's cost thresholds.
pub fn handle_post_outcomes(
    ctx: Context<PostOutcomes>,
    t: i64,
    entry: Vec<f64>,
    exit: Vec<f64>,
    void_mask: u16,
    candles_hash: [u8; 32],
) -> Result<()> {
    let clock = Clock::get()?;
    require!(
        clock.unix_timestamp >= t.saturating_add(SETTLE_AFTER),
        MonkeybenchError::TooEarlyToSettle
    );
    let n = ctx.accounts.round.n as usize;
    let up_mask = arena::up_mask(n, &entry, &exit, &ctx.accounts.round.cost, void_mask)?;

    let key = ctx.accounts.outcomes.key();
    let outcomes = &mut ctx.accounts.outcomes;
    outcomes.t = t;
    outcomes.n = n as u8;
    outcomes.entry[..n].copy_from_slice(&entry);
    outcomes.exit[..n].copy_from_slice(&exit);
    outcomes.void_mask = void_mask;
    outcomes.up_mask = up_mask;
    outcomes.candles_hash = candles_hash;
    outcomes.posted_at = clock.unix_timestamp;
    outcomes.bump = ctx.bumps.outcomes;

    emit!(OutcomesPosted {
        outcomes: key,
        t,
        up_mask,
        void_mask,
        candles_hash,
    });
    Ok(())
}
