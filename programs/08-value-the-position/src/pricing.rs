use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use crate::{Market, MarketError, PRICE_DECIMALS};

pub struct Band {
    pub low: u64,
    pub mid: u64,
    pub high: u64,
}

pub fn read_band(
    update: &PriceUpdateV2,
    feed_id: &[u8; 32],
    max_age: u64,
    clock: &Clock,
) -> Result<Band> {
    let price = update
        .get_price_no_older_than(clock, max_age, feed_id)
        .map_err(|_| MarketError::StalePrice)?;
    let mid = scale(
        u64::try_from(price.price).map_err(|_| MarketError::InvalidPrice)?,
        price.exponent,
    )?;
    let confidence = scale(price.conf, price.exponent)?;
    let low = mid.checked_sub(confidence).ok_or(MarketError::InvalidPrice)?;
    let high = mid.checked_add(confidence).ok_or(MarketError::MathOverflow)?;
    require!(low > 0, MarketError::InvalidPrice);
    Ok(Band { low, mid, high })
}

/// Updates a bounded, time-weighted moving average. A price jump can influence the value
/// immediately by at most elapsed/window; it takes a full window to replace the old value.
pub fn update_average(market: &mut Market, spot: u64, now: i64, window: i64) -> Result<u64> {
    if !market.has_collateral_average {
        market.collateral_average = spot;
        market.collateral_average_updated_at = now;
        market.has_collateral_average = true;
        return Ok(spot);
    }
    let elapsed = now
        .saturating_sub(market.collateral_average_updated_at)
        .clamp(0, window);
    if elapsed > 0 {
        let delta = spot as i128 - market.collateral_average as i128;
        let adjustment = delta
            .checked_mul(elapsed as i128)
            .ok_or(MarketError::MathOverflow)?
            / window as i128;
        let average = (market.collateral_average as i128)
            .checked_add(adjustment)
            .ok_or(MarketError::MathOverflow)?;
        market.collateral_average = u64::try_from(average).map_err(|_| MarketError::MathOverflow)?;
        market.collateral_average_updated_at = now;
    }
    Ok(market.collateral_average)
}

pub fn value(amount: u64, price: u64, decimals: u8) -> Result<u128> {
    Ok((amount as u128)
        .checked_mul(price as u128)
        .ok_or(MarketError::MathOverflow)?
        / 10u128.pow(decimals as u32))
}

pub fn scale(value: u64, exponent: i32) -> Result<u64> {
    require!((-30..=30).contains(&exponent), MarketError::InvalidPrice);
    let target = -(PRICE_DECIMALS as i32);
    let value = value as u128;
    let factor = |power: i32| -> Result<u128> {
        Ok(10u128
            .checked_pow(power as u32)
            .ok_or(MarketError::MathOverflow)?)
    };
    let scaled = if exponent < target {
        value / factor(target - exponent)?
    } else {
        value
            .checked_mul(factor(exponent - target)?)
            .ok_or(MarketError::MathOverflow)?
    };
    u64::try_from(scaled).map_err(|_| MarketError::MathOverflow.into())
}
