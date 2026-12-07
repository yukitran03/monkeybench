use anchor_lang::prelude::*;

use crate::{
    arena::{self, Counts},
    constants::{ENTRY_SEED, MAX_TOKENS, OUTCOMES_SEED, P_MAX, REVEAL_WINDOW, SCORECARD_SEED, SEAL_SEED},
    error::MonkeybenchError,
    events::Revealed,
    state::{Entrant, Entry, Outcomes, Scorecard, Seal},
    ADMIN,
};

/// A team's sealed hour, its outcomes and its scorecard for the seal's period. Reveal and forfeit
/// both write the hour's one Entry, so neither can happen twice and they exclude each other.
#[derive(Accounts)]
pub struct TeamHour<'info> {
    #[account(
        init,
        payer = payer,
        space = 8 + Entry::INIT_SPACE,
        seeds = [ENTRY_SEED, seal.key().as_ref()],
        bump
    )]
    pub entry: Box<Account<'info, Entry>>,
    #[account(seeds = [SEAL_SEED, seal.entrant.as_ref(), &seal.t.to_le_bytes()], bump = seal.bump)]
    pub seal: Box<Account<'info, Seal>>,
    #[account(
        address = seal.entrant,
        constraint = entrant.authority != ADMIN @ MonkeybenchError::HouseSeal
    )]
    pub entrant: Box<Account<'info, Entrant>>,
    #[account(seeds = [OUTCOMES_SEED, &seal.t.to_le_bytes()], bump = outcomes.bump)]
    pub outcomes: Box<Account<'info, Outcomes>>,
    #[account(mut, seeds = [SCORECARD_SEED, seal.period.as_ref(), seal.entrant.as_ref()], bump)]
    pub scorecard: AccountLoader<'info, Scorecard>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// The scored tokens of an hour (void ones dropped): probabilities and whether each went up.
pub(crate) fn scored(ps: &[u16], outcomes: &Outcomes) -> ([u16; MAX_TOKENS], [bool; MAX_TOKENS], usize) {
    let mut p = [0u16; MAX_TOKENS];
    let mut up = [false; MAX_TOKENS];
    let mut k = 0;
    for i in 0..outcomes.n as usize {
        if (outcomes.void_mask >> i) & 1 == 0 {
            p[k] = ps.get(i).copied().unwrap_or(0);
            up[k] = (outcomes.up_mask >> i) & 1 == 1;
            k += 1;
        }
    }
    (p, up, k)
}

/// Reveals a team's calls for a sealed hour, within a day of its outcomes. Anyone may send it:
/// only the calls and salt that hash to the seal are accepted. Scores the hour against the
/// 1,000 monkeys and adds it to the scorecard of the seal's period.
pub fn handle_reveal(ctx: Context<TeamHour>, ps: Vec<u16>, salt: [u8; 32]) -> Result<()> {
    let clock = Clock::get()?;
    let outcomes = &ctx.accounts.outcomes;
    require!(
        clock.unix_timestamp <= outcomes.posted_at.saturating_add(REVEAL_WINDOW),
        MonkeybenchError::RevealClosed
    );
    let n = outcomes.n as usize;
    require!(ps.len() == n, MonkeybenchError::WrongCallCount);
    require!(ps.iter().all(|p| *p <= P_MAX), MonkeybenchError::BadProbability);
    let seal = &ctx.accounts.seal;
    require!(
        arena::commitment(seal.t, &seal.entrant, &ps, &salt) == seal.commitment,
        MonkeybenchError::CommitmentMismatch
    );

    let (p, up, k) = scored(&ps, outcomes);
    let brier_hour: u64 = (0..k).map(|j| arena::squared_error(p[j], up[j])).sum();
    let mut counts = Counts::default();
    if k > 0 {
        let seed = arena::monkey_seed(seal.t, &outcomes.entry[..n], &outcomes.exit[..n], outcomes.void_mask);
        let mut card = ctx.accounts.scorecard.load_mut()?;
        let new_sum = card.brier_sum + brier_hour;
        counts = arena::score_into(&p[..k], &up[..k], &seed, brier_hour, new_sum, &mut card.monkey_totals);
        card.brier_sum = new_sum;
        card.calls += k as u32;
        card.hours += 1;
        card.monkeys_worse = counts.worse;
        card.monkeys_tied = counts.tied;
        card.first_t = if card.first_t == 0 { seal.t } else { card.first_t.min(seal.t) };
        card.last_t = card.last_t.max(seal.t);
    }

    let (seal_key, entrant, period, t) = (seal.key(), seal.entrant, seal.period, seal.t);
    let entry_key = ctx.accounts.entry.key();
    let entry = &mut ctx.accounts.entry;
    entry.seal = seal_key;
    entry.entrant = entrant;
    entry.period = period;
    entry.t = t;
    entry.n = n as u8;
    entry.ps[..n].copy_from_slice(&ps);
    entry.forfeited = false;
    entry.scored = k as u8;
    entry.brier_hour = brier_hour as u32;
    entry.monkeys_worse_hour = counts.worse_hour;
    entry.monkeys_tied_hour = counts.tied_hour;
    entry.at = clock.unix_timestamp;
    entry.bump = ctx.bumps.entry;

    emit!(Revealed {
        entry: entry_key,
        entrant,
        period,
        t,
        scored: k as u8,
        brier_hour: brier_hour as u32,
        monkeys_worse_hour: counts.worse_hour,
    });
    Ok(())
}
