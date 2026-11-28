use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{Config, MAX_ORACLE_KEYS, VaultError};

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = admin,
        seeds = [b"vault"],
        bump,
        token::mint = mint,
        token::authority = config,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn initialize(ctx: Context<Initialize>, oracle_keys: Vec<Pubkey>) -> Result<()> {
    require!(
        !oracle_keys.is_empty() && oracle_keys.len() <= MAX_ORACLE_KEYS,
        VaultError::TooManyKeys
    );
    let mut unique = oracle_keys.clone();
    unique.sort();
    unique.dedup();
    require!(unique.len() == oracle_keys.len(), VaultError::DuplicateKey);

    ctx.accounts.config.set_inner(Config {
        admin: ctx.accounts.admin.key(),
        mint: ctx.accounts.mint.key(),
        oracle_keys,
        bump: ctx.bumps.config,
    });
    Ok(())
}
