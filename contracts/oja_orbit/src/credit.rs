//! Credit ladder and repayment math. Amounts are stroops except ladder rungs,
//! which are whole USDC and scaled by the caller.

pub const MIN_SALES: u32 = 5;
pub const MIN_PAYERS: u32 = 3;
pub const VOLUME_BPS: i128 = 3_000;
pub const REPAY_BPS: u32 = 2_000;
pub const FEE_BPS: u32 = 500;
const BPS: i128 = 10_000;

/// Whole-USDC cap by completed advances: 10, 25, 50, 100.
pub fn ladder_cap(completed: u32) -> i128 {
    match completed {
        0 => 10,
        1 => 25,
        2 => 50,
        _ => 100,
    }
}

pub fn volume_cap(total_received: i128) -> i128 {
    total_received.saturating_mul(VOLUME_BPS) / BPS
}

pub fn fee_on(principal: i128) -> i128 {
    principal.saturating_mul(FEE_BPS as i128) / BPS
}

/// Reflector prices use 14 decimals. USDC uses 7. Dividing by 10^(14-7) converts.
pub const PRICE_TO_STROOPS: i128 = 10_000_000;
pub const STALE_SECS: u64 = 900;
pub const SKEW_SECS: u64 = 120;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum QuoteError {
    NeedFive,
    NonPositive,
    Stale,
    Future,
}

/// Median of the five newest samples, then round USDC stroops up.
/// `prices` and `timestamps` are newest-first, matching Reflector `prices`.
pub fn quote_usdc(
    amount: i128,
    prices: &[i128],
    timestamps: &[u64],
    now: u64,
) -> Result<i128, QuoteError> {
    if amount <= 0 || prices.len() < 5 || timestamps.len() < 5 {
        return Err(QuoteError::NeedFive);
    }
    let mut sample = [0i128; 5];
    let mut newest = 0u64;
    for i in 0..5 {
        let price = prices[i];
        if price <= 0 {
            return Err(QuoteError::NonPositive);
        }
        sample[i] = price;
        if timestamps[i] > newest {
            newest = timestamps[i];
        }
    }
    if newest > now.saturating_add(SKEW_SECS) {
        return Err(QuoteError::Future);
    }
    if now.saturating_sub(newest) > STALE_SECS {
        return Err(QuoteError::Stale);
    }
    sample.sort_unstable();
    let median = sample[2];
    let num = amount.checked_mul(median).ok_or(QuoteError::NonPositive)?;
    Ok(num.saturating_add(PRICE_TO_STROOPS - 1) / PRICE_TO_STROOPS)
}

/// Share of this sale that goes to the lender, never more than `remaining`.
pub fn repay_slice(sale: i128, remaining: i128) -> i128 {
    if sale <= 0 || remaining <= 0 {
        return 0;
    }
    let slice = sale.saturating_mul(REPAY_BPS as i128) / BPS;
    if slice < remaining { slice } else { remaining }
}

#[cfg(test)]
mod math_tests {
    use super::*;

    #[test]
    fn ladder_steps() {
        assert_eq!(ladder_cap(0), 10);
        assert_eq!(ladder_cap(1), 25);
        assert_eq!(ladder_cap(2), 50);
        assert_eq!(ladder_cap(9), 100);
    }

    #[test]
    fn volume_is_thirty_percent() {
        assert_eq!(volume_cap(100), 30);
        assert_eq!(volume_cap(0), 0);
    }

    #[test]
    fn fee_is_five_percent() {
        assert_eq!(fee_on(10_000_000), 500_000);
    }

    #[test]
    fn repay_caps_at_remaining() {
        assert_eq!(repay_slice(100, 10), 10);
        assert_eq!(repay_slice(100, 50), 20);
        assert_eq!(repay_slice(0, 50), 0);
    }

    #[test]
    fn median_matches_reflector_eur_sample() {
        // First five of a live testnet `prices(EUR, 5)` read on 2026-12-14.
        // The feed returned six records; the quote uses the newest five.
        let prices = [
            107_547_021_692_921,
            107_546_284_458_848,
            107_547_096_876_316,
            107_548_660_675_194,
            107_552_737_431_134,
        ];
        let timestamps = [
            1_797_267_000u64,
            1_797_266_700,
            1_797_266_400,
            1_797_266_100,
            1_797_265_800,
        ];
        let quoted = quote_usdc(1_600, &prices, &timestamps, 1_797_267_000).unwrap();
        assert_eq!(quoted, 17_207_535_501);
        assert_eq!(
            quote_usdc(1_600, &prices, &timestamps, 1_797_267_000 + 901),
            Err(QuoteError::Stale)
        );
        assert_eq!(
            quote_usdc(1_600, &prices[..4], &timestamps[..4], 1_797_267_000),
            Err(QuoteError::NeedFive)
        );
    }
}
