use anchor_lang::prelude::*;

#[error_code]
pub enum RoundError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("The round is closed for new entries")]
    RoundClosed,
    #[msg("The round has not ended yet")]
    RoundNotEnded,
    #[msg("The round is already settled")]
    AlreadySettled,
    #[msg("The swap returned less than the minimum")]
    SlippageExceeded,
    #[msg("The round is still within its settlement period")]
    RefundTooEarly,
    #[msg("This entry was already refunded")]
    AlreadyRefunded,
    #[msg("A round that has started refunding cannot be settled")]
    RefundsStarted,
    #[msg("A swap venue change is already pending or does not match it")]
    InvalidDexChange,
    #[msg("The swap venue change delay has not elapsed")]
    DexChangeTooEarly,
}
