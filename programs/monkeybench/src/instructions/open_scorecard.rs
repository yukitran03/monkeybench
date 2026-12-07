use anchor_lang::prelude::*;

use crate::{
    constants::SCORECARD_SEED,
    error::MonkeybenchError,
    events::ScorecardOpened,
    state::{Entrant, Period, Scorecard},
    ADMIN,
};

#[derive(Accounts)]
pub struct OpenScorecard<'info> {
    #[account(
        init,
        payer = payer,
        space = 8 + std::mem::size_of::<Scorecard>(),
        seeds = [SCORECARD_SEED, period.key().as_ref(), entrant.key().as_ref()],
        bump
    )]
    pub scorecard: AccountLoader<'info, Scorecard>,
    pub period: Account<'info, Period>,
    /// The house team's seal is a research record; it has no scorecard.
    #[account(constraint = entrant.authority != ADMIN @ MonkeybenchError::HouseSeal)]
    pub entrant: Account<'info, Entrant>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Opens a team's empty scorecard for a period. Anyone may pay for it.
pub fn handle_open_scorecard(ctx: Context<OpenScorecard>) -> Result<()> {
    let key = ctx.accounts.scorecard.key();
    let period = ctx.accounts.period.key();
    let entrant = ctx.accounts.entrant.key();
    let mut card = ctx.accounts.scorecard.load_init()?;
    card.entrant = entrant;
    card.period = period;
    card.bump = ctx.bumps.scorecard;

    emit!(ScorecardOpened {
        scorecard: key,
        period,
        entrant,
    });
    Ok(())
}
