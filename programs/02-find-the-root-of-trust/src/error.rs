use anchor_lang::prelude::*;

#[error_code]
pub enum VaultError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("The oracle key list is empty or too large")]
    TooManyKeys,
    #[msg("Duplicate oracle key")]
    DuplicateKey,
    #[msg("The instructions account is not the canonical instructions sysvar")]
    WrongInstructionsSysvar,
    #[msg("The instruction before this one is not an Ed25519 signature check")]
    NotEd25519,
    #[msg("The instructions account has an unexpected layout")]
    MalformedSysvar,
    #[msg("The Ed25519 instruction has an unexpected layout")]
    MalformedEd25519,
    #[msg("The signer is not in the config PDA oracle key list")]
    KeyNotAllowed,
    #[msg("The signed message does not match this withdrawal")]
    MessageMismatch,
}
