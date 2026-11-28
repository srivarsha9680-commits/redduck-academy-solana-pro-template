use anchor_lang::prelude::*;

use crate::{Config, RoundError, DEX_CHANGE_DELAY_SECONDS};

#[derive(Accounts)]
#[instruction(new_program: Pubkey)]
pub struct ChangeDex<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    /// CHECK: this account must be the executable program whose address is being scheduled.
    #[account(address = new_program)]
    pub new_program_account: UncheckedAccount<'info>,
}

/// Calling once schedules a venue. Calling again with that same venue after the delay activates it.
pub fn change_dex(ctx: Context<ChangeDex>, new_program: Pubkey) -> Result<()> {
    require!(ctx.accounts.new_program_account.executable, RoundError::InvalidDexChange);
    let config = &mut ctx.accounts.config;
    let now = Clock::get()?.unix_timestamp;
    if config.pending_dex_program == Pubkey::default() {
        require!(new_program != config.dex_program, RoundError::InvalidDexChange);
        config.pending_dex_program = new_program;
        config.dex_change_after = now
            .checked_add(DEX_CHANGE_DELAY_SECONDS)
            .ok_or(RoundError::MathOverflow)?;
        return Ok(());
    }

    require!(new_program == config.pending_dex_program, RoundError::InvalidDexChange);
    require!(now >= config.dex_change_after, RoundError::DexChangeTooEarly);
    config.dex_program = new_program;
    config.pending_dex_program = Pubkey::default();
    config.dex_change_after = 0;
    Ok(())
}
