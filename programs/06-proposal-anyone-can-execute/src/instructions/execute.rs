use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::solana_program::program::invoke_signed;

use crate::{Config, MultisigError, Proposal};

/// Runs an approved stored instruction with the vault PDA as its only possible signer.
#[derive(Accounts)]
pub struct Execute<'info> {
    pub executor: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"proposal", proposal.id.to_le_bytes().as_ref()], bump = proposal.bump)]
    pub proposal: Account<'info, Proposal>,
    /// CHECK: the treasury PDA that signs the stored instruction.
    #[account(seeds = [b"vault"], bump = config.vault_bump)]
    pub vault: UncheckedAccount<'info>,
}

pub fn execute<'info>(ctx: Context<'_, '_, 'info, 'info, Execute<'info>>) -> Result<()> {
    let proposal = &ctx.accounts.proposal;
    require!(
        proposal.approvals >= ctx.accounts.config.threshold,
        MultisigError::NotApproved
    );
    require!(!proposal.executed, MultisigError::AlreadyExecuted);
    require!(
        Clock::get()?.unix_timestamp < proposal.expires_at,
        MultisigError::Expired
    );
    require!(
        ctx.remaining_accounts.len() == proposal.metas.len() + 1,
        MultisigError::AccountMismatch
    );
    for (meta, account) in proposal
        .metas
        .iter()
        .zip(ctx.remaining_accounts.iter())
    {
        require_keys_eq!(meta.pubkey, account.key(), MultisigError::AccountMismatch);
        require!(meta.is_writable == account.is_writable, MultisigError::AccountMismatch);
        require!(
            !meta.is_signer || meta.pubkey == ctx.accounts.vault.key(),
            MultisigError::AccountMismatch
        );
    }
    let program_account = ctx.remaining_accounts.last().ok_or(MultisigError::AccountMismatch)?;
    require_keys_eq!(
        proposal.program_id,
        program_account.key(),
        MultisigError::AccountMismatch
    );
    require!(
        !program_account.is_writable
            && !program_account.is_signer
            && program_account.executable,
        MultisigError::AccountMismatch
    );
    let metas = proposal
        .metas
        .iter()
        .map(|meta| AccountMeta {
            pubkey: meta.pubkey,
            is_signer: meta.is_signer,
            is_writable: meta.is_writable,
        })
        .collect();
    let seeds: &[&[u8]] = &[b"vault", &[ctx.accounts.config.vault_bump]];
    invoke_signed(
        &Instruction {
            program_id: proposal.program_id,
            accounts: metas,
            data: proposal.data.clone(),
        },
        ctx.remaining_accounts,
        &[seeds],
    )?;
    ctx.accounts.proposal.executed = true;
    Ok(())
}
