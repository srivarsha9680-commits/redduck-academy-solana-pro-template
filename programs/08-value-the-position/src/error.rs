use anchor_lang::prelude::*;

#[error_code]
pub enum MarketError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("The borrow limit must be below the liquidation limit")]
    InvalidParams,
    #[msg("The Pyth price is stale or unavailable")]
    StalePrice,
    #[msg("The oracle price or confidence band is invalid")]
    InvalidPrice,
    #[msg("The new debt exceeds the borrow limit")]
    BorrowLimitExceeded,
    #[msg("The position is not above the liquidation limit")]
    NotLiquidatable,
    #[msg("The position has no debt")]
    NoDebt,
}
