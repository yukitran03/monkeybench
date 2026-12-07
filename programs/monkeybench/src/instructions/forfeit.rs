use anchor_lang::prelude::*;

use crate::{
    constants::REVEAL_WINDOW, error::MonkeybenchError, events::Forfeited,
    instructions::reveal::{scored, TeamHour},
};

/// Records a sealed hour that was not revealed within a day of its outcomes. Anyone may send it.
/// Its scorable calls count as missed (Brier 1), so a team cannot hide its bad hours.
pub fn handle_forfeit(ctx: Context<TeamHour>) -> Result<()> {
    let clock = Clock::get()?;
    let outcomes = &ctx.accounts.outcomes;
    require!(
        clock.unix_timestamp > outcomes.posted_at.saturating_add(REVEAL_WINDOW),
        MonkeybenchError::TooEarlyToForfeit
    );
    let (_, _, k) = scored(&[], outcomes);
    if k > 0 {
        let mut card = ctx.accounts.scorecard.load_mut()?;
        card.missed_hours += 1;
        card.missed_calls += k as u32;
    }

    let seal = &ctx.accounts.seal;
    let (seal_key, entrant, period, t) = (seal.key(), seal.entrant, seal.period, seal.t);
    let n = outcomes.n;
    let entry_key = ctx.accounts.entry.key();
    let entry = &mut ctx.accounts.entry;
    entry.seal = seal_key;
    entry.entrant = entrant;
    entry.period = period;
    entry.t = t;
    entry.n = n;
    entry.forfeited = true;
    entry.scored = k as u8;
    entry.at = clock.unix_timestamp;
    entry.bump = ctx.bumps.entry;

    emit!(Forfeited {
        entry: entry_key,
        entrant,
        period,
        t,
        missed_calls: k as u8,
    });
    Ok(())
}
