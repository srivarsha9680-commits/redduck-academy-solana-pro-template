use anchor_lang::prelude::*;

use crate::{Config, MultisigError, Proposal};

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(mut)]
    pub caller: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        mut,
        seeds = [b"proposal", proposal.id.to_le_bytes().as_ref()],
        bump = proposal.bump,
        close = caller,
    )]
    pub proposal: Account<'info, Proposal>,
}

pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
    require!(!ctx.accounts.proposal.executed, MultisigError::AlreadyExecuted);
    let now = Clock::get()?.unix_timestamp;
    if now < ctx.accounts.proposal.expires_at {
        require!(
            ctx.accounts.proposal.proposer == ctx.accounts.caller.key()
                || ctx.accounts.config.is_member(&ctx.accounts.caller.key()),
            MultisigError::CannotCancel
        );
    }
    Ok(())
}
