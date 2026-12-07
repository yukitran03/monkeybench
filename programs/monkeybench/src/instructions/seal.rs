use anchor_lang::prelude::*;

use crate::{
    constants::{HOUR, SEAL_SEED},
    error::MonkeybenchError,
    events::Sealed,
    state::{Entrant, Period, Seal},
};

#[derive(Accounts)]
#[instruction(t: i64)]
pub struct SealHour<'info> {
    /// One per team and hour. A second seal for the same hour fails here, whatever the period.
    #[account(
        init,
        payer = authority,
        space = 8 + Seal::INIT_SPACE,
        seeds = [SEAL_SEED, entrant.key().as_ref(), &t.to_le_bytes()],
        bump
    )]
    pub seal: Account<'info, Seal>,
    #[account(mut, has_one = authority @ MonkeybenchError::Unauthorized)]
    pub entrant: Account<'info, Entrant>,
    pub period: Account<'info, Period>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Seals a team's commitment for the hour starting at `t`, before that hour starts.
pub fn handle_seal(ctx: Context<SealHour>, t: i64, commitment: [u8; 32]) -> Result<()> {
    require!(t.rem_euclid(HOUR) == 0, MonkeybenchError::NotOnTheHour);
    require!(t >= ctx.accounts.period.start_t, MonkeybenchError::BeforePeriodStart);
    let clock = Clock::get()?;
    require!(clock.unix_timestamp < t, MonkeybenchError::TooLate);

    let key = ctx.accounts.seal.key();
    let entrant_key = ctx.accounts.entrant.key();
    let period_key = ctx.accounts.period.key();
    let seal = &mut ctx.accounts.seal;
    seal.entrant = entrant_key;
    seal.period = period_key;
    seal.t = t;
    seal.commitment = commitment;
    seal.sealed_at = clock.unix_timestamp;
    seal.slot = clock.slot;
    seal.bump = ctx.bumps.seal;

    let entrant = &mut ctx.accounts.entrant;
    entrant.seal_count = entrant.seal_count.saturating_add(1);

    emit!(Sealed {
        seal: key,
        entrant: entrant_key,
        period: period_key,
        t,
        commitment,
    });
    Ok(())
}
