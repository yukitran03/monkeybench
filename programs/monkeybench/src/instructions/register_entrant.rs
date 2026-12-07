use anchor_lang::prelude::*;

use crate::{
    constants::{ENTRANT_SEED, NAME_LEN},
    error::MonkeybenchError,
    events::EntrantRegistered,
    state::Entrant,
};

#[derive(Accounts)]
pub struct RegisterEntrant<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Entrant::INIT_SPACE,
        seeds = [ENTRANT_SEED, authority.key().as_ref()],
        bump
    )]
    pub entrant: Account<'info, Entrant>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

/// Registers the signing wallet as a team. Anyone may join; the wallet pays its own rent.
pub fn handle_register_entrant(ctx: Context<RegisterEntrant>, name: String) -> Result<()> {
    let bytes = name.as_bytes();
    require!(
        !bytes.is_empty() && bytes.len() <= NAME_LEN && bytes.iter().all(|b| (0x20..=0x7e).contains(b)),
        MonkeybenchError::BadName
    );
    let mut padded = [0u8; NAME_LEN];
    padded[..bytes.len()].copy_from_slice(bytes);

    let key = ctx.accounts.entrant.key();
    let authority = ctx.accounts.authority.key();
    let entrant = &mut ctx.accounts.entrant;
    entrant.authority = authority;
    entrant.name = padded;
    entrant.created_at = Clock::get()?.unix_timestamp;
    entrant.seal_count = 0;
    entrant.bump = ctx.bumps.entrant;

    emit!(EntrantRegistered {
        entrant: key,
        authority,
        name: padded,
    });
    Ok(())
}
