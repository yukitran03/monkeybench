use anchor_lang::prelude::*;

use crate::{
    constants::{HOUR, MAX_TOKENS, ROUND_SEED},
    error::MonkeybenchError,
    events::RoundOpened,
    state::Round,
    ADMIN,
};

#[derive(Accounts)]
#[instruction(t: i64)]
pub struct OpenRound<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + Round::INIT_SPACE,
        seeds = [ROUND_SEED, &t.to_le_bytes()],
        bump
    )]
    pub round: Box<Account<'info, Round>>,
    #[account(mut, address = ADMIN @ MonkeybenchError::Unauthorized)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Fixes hour `t`'s tokens, pools and cost thresholds before the hour starts, so every team calls
/// the same list and nobody can change it after seeing a call.
pub fn handle_open_round(
    ctx: Context<OpenRound>,
    t: i64,
    tokens: Vec<Pubkey>,
    pools: Vec<Pubkey>,
    cost: Vec<f64>,
    universe_hash: [u8; 32],
) -> Result<()> {
    require!(t.rem_euclid(HOUR) == 0, MonkeybenchError::NotOnTheHour);
    let clock = Clock::get()?;
    require!(clock.unix_timestamp < t, MonkeybenchError::TooLate);
    let n = tokens.len();
    require!(
        (1..=MAX_TOKENS).contains(&n) && pools.len() == n && cost.len() == n,
        MonkeybenchError::BadUniverse
    );
    require!(
        cost.iter().all(|c| c.is_finite() && *c >= 0.0 && *c < 1.0),
        MonkeybenchError::BadUniverse
    );

    let key = ctx.accounts.round.key();
    let round = &mut ctx.accounts.round;
    round.t = t;
    round.n = n as u8;
    round.tokens[..n].copy_from_slice(&tokens);
    round.pools[..n].copy_from_slice(&pools);
    round.cost[..n].copy_from_slice(&cost);
    round.universe_hash = universe_hash;
    round.opened_at = clock.unix_timestamp;
    round.bump = ctx.bumps.round;

    emit!(RoundOpened {
        round: key,
        t,
        n: n as u8,
        universe_hash,
    });
    Ok(())
}
