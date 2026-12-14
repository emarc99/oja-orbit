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
}
