#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, Env, String, Symbol,
};

mod credit;
mod reflector;

use reflector::{ReflectorAsset, ReflectorClient};

use credit::{
    fee_on, ladder_cap, quote_usdc, repay_slice, volume_cap, QuoteError, FEE_BPS, MIN_PAYERS,
    MIN_SALES, REPAY_BPS,
};

const STROOPS: i128 = 10_000_000;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Merchant(Address),
    Receipt(Address, u64),
    Advance(u64),
    NextAdvance,
    PayerSeen(Address, Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Merchant {
    pub owner: Address,
    pub name: String,
    pub usdc: Address,
    pub sale_count: u32,
    pub total_received: i128,
    pub unique_payers: u32,
    pub completed_advances: u32,
    /// 0 when no advance is open (requested or active).
    pub open_advance: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub payer: Address,
    pub gross: i128,
    pub to_lender: i128,
    pub to_merchant: i128,
    pub ngn_amount: i128,
    pub fx_rate: i128,
    pub oracle_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Advance {
    pub id: u64,
    pub merchant: Address,
    pub lender: Address,
    pub principal: i128,
    pub total_due: i128,
    pub repaid: i128,
    /// false until `fund_advance`; true while collecting repayments.
    pub funded: bool,
    pub closed: bool,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInit = 1,
    NotInit = 2,
    SelfPay = 3,
    BadAmount = 4,
    DuplicateInvoice = 5,
    OpenAdvance = 6,
    Gates = 7,
    OverCap = 8,
    NoAdvance = 9,
    AlreadyFunded = 10,
    Closed = 11,
    NotFound = 12,
    SelfFund = 13,
    NeedFive = 14,
    BadPrice = 15,
    StaleQuote = 16,
    FutureQuote = 17,
}

#[contract]
pub struct OjaOrbit;

#[contractimpl]
impl OjaOrbit {
    pub fn init_merchant(env: Env, owner: Address, name: String, usdc: Address) -> Result<(), Error> {
        owner.require_auth();
        let key = DataKey::Merchant(owner.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyInit);
        }
        let merchant = Merchant {
            owner,
            name,
            usdc,
            sale_count: 0,
            total_received: 0,
            unique_payers: 0,
            completed_advances: 0,
            open_advance: 0,
        };
        env.storage().persistent().set(&key, &merchant);
        Ok(())
    }

    /// Pay a sale in USDC. If an advance is funded, `REPAY_BPS` of the sale
    /// (capped at the remaining due) is sent to the lender and the rest to the merchant.
    pub fn pay_invoice(
        env: Env,
        merchant: Address,
        payer: Address,
        amount: i128,
        invoice_id: u64,
        ngn_amount: i128,
        fx_rate: i128,
        oracle_ts: u64,
    ) -> Result<Receipt, Error> {
        payer.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        let mut m = Self::load_merchant(&env, &merchant)?;
        if payer == m.owner {
            return Err(Error::SelfPay);
        }
        let receipt_key = DataKey::Receipt(merchant.clone(), invoice_id);
        if env.storage().persistent().has(&receipt_key) {
            return Err(Error::DuplicateInvoice);
        }

        let mut to_lender: i128 = 0;
        if m.open_advance != 0 {
            let mut adv = Self::load_advance(&env, m.open_advance)?;
            if adv.funded && !adv.closed {
                let remaining = adv.total_due.saturating_sub(adv.repaid);
                to_lender = repay_slice(amount, remaining);
                if to_lender > 0 {
                    token::Client::new(&env, &m.usdc).transfer(&payer, &adv.lender, &to_lender);
                    adv.repaid = adv.repaid.saturating_add(to_lender);
                    if adv.repaid >= adv.total_due {
                        adv.closed = true;
                        m.open_advance = 0;
                        m.completed_advances = m.completed_advances.saturating_add(1);
                    }
                    env.storage()
                        .persistent()
                        .set(&DataKey::Advance(adv.id), &adv);
                }
            }
        }

        let to_merchant = amount.saturating_sub(to_lender);
        if to_merchant > 0 {
            token::Client::new(&env, &m.usdc).transfer(&payer, &m.owner, &to_merchant);
        }

        let seen_key = DataKey::PayerSeen(merchant.clone(), payer.clone());
        if !env.storage().persistent().has(&seen_key) {
            env.storage().persistent().set(&seen_key, &true);
            m.unique_payers = m.unique_payers.saturating_add(1);
        }
        m.sale_count = m.sale_count.saturating_add(1);
        m.total_received = m.total_received.saturating_add(amount);
        env.storage()
            .persistent()
            .set(&DataKey::Merchant(merchant), &m);

        let receipt = Receipt {
            payer,
            gross: amount,
            to_lender,
            to_merchant,
            ngn_amount,
            fx_rate,
            oracle_ts,
        };
        env.storage().persistent().set(&receipt_key, &receipt);
        Ok(receipt)
    }

    pub fn request_advance(env: Env, merchant: Address, principal: i128) -> Result<u64, Error> {
        let m = Self::load_merchant(&env, &merchant)?;
        m.owner.require_auth();
        if principal <= 0 {
            return Err(Error::BadAmount);
        }
        if m.open_advance != 0 {
            return Err(Error::OpenAdvance);
        }
        if m.sale_count < MIN_SALES || m.unique_payers < MIN_PAYERS {
            return Err(Error::Gates);
        }
        let cap = Self::max_principal(&m);
        if principal > cap {
            return Err(Error::OverCap);
        }
        let mut next: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextAdvance)
            .unwrap_or(1);
        if next == 0 {
            next = 1;
        }
        let advance = Advance {
            id: next,
            merchant: merchant.clone(),
            lender: m.owner.clone(),
            principal,
            total_due: principal.saturating_add(fee_on(principal)),
            repaid: 0,
            funded: false,
            closed: false,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Advance(next), &advance);
        env.storage().instance().set(&DataKey::NextAdvance, &(next + 1));
        let mut m = m;
        m.open_advance = next;
        env.storage()
            .persistent()
            .set(&DataKey::Merchant(merchant), &m);
        Ok(next)
    }

    pub fn fund_advance(env: Env, advance_id: u64, lender: Address) -> Result<(), Error> {
        lender.require_auth();
        let mut adv = Self::load_advance(&env, advance_id)?;
        if adv.closed {
            return Err(Error::Closed);
        }
        if adv.funded {
            return Err(Error::AlreadyFunded);
        }
        let m = Self::load_merchant(&env, &adv.merchant)?;
        if m.open_advance != advance_id {
            return Err(Error::NoAdvance);
        }
        if lender == m.owner {
            return Err(Error::SelfFund);
        }
        token::Client::new(&env, &m.usdc).transfer(&lender, &m.owner, &adv.principal);
        adv.lender = lender;
        adv.funded = true;
        env.storage()
            .persistent()
            .set(&DataKey::Advance(advance_id), &adv);
        Ok(())
    }

    pub fn merchant(env: Env, owner: Address) -> Result<Merchant, Error> {
        Self::load_merchant(&env, &owner)
    }

    pub fn advance(env: Env, id: u64) -> Result<Advance, Error> {
        Self::load_advance(&env, id)
    }

    pub fn receipt(env: Env, merchant: Address, invoice_id: u64) -> Result<Receipt, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Receipt(merchant, invoice_id))
            .ok_or(Error::NotFound)
    }

    /// Max new principal in stroops: min(ladder, 30% of volume).
    pub fn max_advance(env: Env, merchant: Address) -> Result<i128, Error> {
        let m = Self::load_merchant(&env, &merchant)?;
        if m.sale_count < MIN_SALES || m.unique_payers < MIN_PAYERS || m.open_advance != 0 {
            return Ok(0);
        }
        Ok(Self::max_principal(&m))
    }

    /// Median of the five newest Reflector samples, rounded up to USDC stroops.
    /// `prices` and `timestamps` are newest-first. `now` is the ledger timestamp.
    pub fn preview_quote(
        env: Env,
        amount: i128,
        prices: soroban_sdk::Vec<i128>,
        timestamps: soroban_sdk::Vec<u64>,
    ) -> Result<i128, Error> {
        if prices.len() < 5 || timestamps.len() < 5 {
            return Err(Error::NeedFive);
        }
        let mut sample = [0i128; 5];
        let mut times = [0u64; 5];
        for i in 0..5u32 {
            sample[i as usize] = prices.get(i).ok_or(Error::NeedFive)?;
            times[i as usize] = timestamps.get(i).ok_or(Error::NeedFive)?;
        }
        quote_usdc(amount, &sample, &times, env.ledger().timestamp()).map_err(map_quote)
    }

    /// Read five prices from a Reflector-shaped oracle and quote `amount` of that symbol.
    /// Testnet fiat has no NGN row, so a live NGN call fails closed.
    pub fn quote_oracle(
        env: Env,
        oracle: Address,
        symbol: Symbol,
        amount: i128,
    ) -> Result<i128, Error> {
        let feed = ReflectorClient::new(&env, &oracle);
        let prices = feed
            .prices(&ReflectorAsset::Other(symbol), &5)
            .ok_or(Error::NeedFive)?;
        if prices.len() < 5 {
            return Err(Error::NeedFive);
        }
        let mut sample = [0i128; 5];
        let mut times = [0u64; 5];
        for i in 0..5u32 {
            let row = prices.get(i).ok_or(Error::NeedFive)?;
            sample[i as usize] = row.price;
            times[i as usize] = row.timestamp;
        }
        quote_usdc(amount, &sample, &times, env.ledger().timestamp()).map_err(map_quote)
    }

    pub fn terms(env: Env) -> (u32, u32, u32, u32) {
        let _ = env;
        (MIN_SALES, MIN_PAYERS, REPAY_BPS, FEE_BPS)
    }
}

fn map_quote(err: QuoteError) -> Error {
    match err {
        QuoteError::NeedFive => Error::NeedFive,
        QuoteError::NonPositive => Error::BadPrice,
        QuoteError::Stale => Error::StaleQuote,
        QuoteError::Future => Error::FutureQuote,
    }
}

impl OjaOrbit {
    fn load_merchant(env: &Env, owner: &Address) -> Result<Merchant, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Merchant(owner.clone()))
            .ok_or(Error::NotInit)
    }

    fn load_advance(env: &Env, id: u64) -> Result<Advance, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Advance(id))
            .ok_or(Error::NoAdvance)
    }

    fn max_principal(m: &Merchant) -> i128 {
        let ladder = ladder_cap(m.completed_advances).saturating_mul(STROOPS);
        let vol = volume_cap(m.total_received);
        if ladder < vol { ladder } else { vol }
    }
}

#[cfg(test)]
mod test;
