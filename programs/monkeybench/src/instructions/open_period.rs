use anchor_lang::prelude::*;

use crate::{
    constants::{HOUR, PERIOD_SEED},
    error::MonkeybenchError,
    events::PeriodOpened,
    state::Period,
    ADMIN,
};

#[derive(Accounts)]
#[instruction(config_hash: [u8; 32], prereg_hash: [u8; 32], start_t: i64)]
pub struct OpenPeriod<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + Period::INIT_SPACE,
        seeds = [PERIOD_SEED, config_hash.as_ref(), &start_t.to_le_bytes()],
        bump
    )]
    pub period: Account<'info, Period>,
    #[account(mut, address = ADMIN @ MonkeybenchError::Unauthorized)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Anchors a period's config and pre-registration. Its first hour must still be in the future,
/// so the rules always come before the data.
pub fn handle_open_period(
    ctx: Context<OpenPeriod>,
    config_hash: [u8; 32],
    prereg_hash: [u8; 32],
    start_t: i64,
    official: bool,
) -> Result<()> {
    require!(start_t.rem_euclid(HOUR) == 0, MonkeybenchError::NotOnTheHour);
    let clock = Clock::get()?;
    require!(clock.unix_timestamp < start_t, MonkeybenchError::TooLate);

    let key = ctx.accounts.period.key();
    let period = &mut ctx.accounts.period;
    period.config_hash = config_hash;
    period.prereg_hash = prereg_hash;
    period.start_t = start_t;
    period.official = official;
    period.opened_at = clock.unix_timestamp;
    period.opened_slot = clock.slot;
    period.bump = ctx.bumps.period;

    emit!(PeriodOpened {
        period: key,
        config_hash,
        prereg_hash,
        start_t,
        official,
    });
    Ok(())
}
