use super::*;
use crate::reflector::{PriceData, ReflectorAsset};
use crate::credit::fee_on;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String, Symbol,
};

fn setup() -> (Env, Address, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(OjaOrbit, ());
    let owner = Address::generate(&env);
    let payer_a = Address::generate(&env);
    let payer_b = Address::generate(&env);
    let payer_c = Address::generate(&env);
    let lender = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin.clone());
    let usdc = sac.address();
    StellarAssetClient::new(&env, &usdc).mint(&owner, &(1_000 * STROOPS));
    StellarAssetClient::new(&env, &usdc).mint(&payer_a, &(1_000 * STROOPS));
    StellarAssetClient::new(&env, &usdc).mint(&payer_b, &(1_000 * STROOPS));
    StellarAssetClient::new(&env, &usdc).mint(&payer_c, &(1_000 * STROOPS));
    StellarAssetClient::new(&env, &usdc).mint(&lender, &(1_000 * STROOPS));
    let client = OjaOrbitClient::new(&env, &contract_id);
    client.init_merchant(&owner, &String::from_str(&env, "Stall 04"), &usdc);
    (env, contract_id, owner, usdc, lender)
}

fn payers(env: &Env) -> (Address, Address, Address) {
    // Recreate is wrong — tests below mint their own. This helper is unused.
    let _ = env;
    (
        Address::generate(env),
        Address::generate(env),
        Address::generate(env),
    )
}

#[test]
fn rejects_self_pay_and_duplicate() {
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(OjaOrbit, ());
    let owner = Address::generate(&env);
    let buyer = Address::generate(&env);
    let admin = Address::generate(&env);
    let usdc = env.register_stellar_asset_contract_v2(admin).address();
    let asset = StellarAssetClient::new(&env, &usdc);
    asset.mint(&owner, &(100 * STROOPS));
    asset.mint(&buyer, &(100 * STROOPS));
    let c = OjaOrbitClient::new(&env, &id);
    c.init_merchant(&owner, &String::from_str(&env, "A"), &usdc);
    let err = c.try_pay_invoice(&owner, &owner, &STROOPS, &1, &0, &0, &0);
    assert!(err.is_err());
    c.pay_invoice(&owner, &buyer, &STROOPS, &1, &0, &0, &0);
    let dup = c.try_pay_invoice(&owner, &buyer, &STROOPS, &1, &0, &0, &0);
    assert!(dup.is_err());
    let bal = TokenClient::new(&env, &usdc).balance(&owner);
    assert_eq!(bal, 101 * STROOPS);
}

#[test]
fn ladder_stays_shut_until_gates() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);
    let id = env.register(OjaOrbit, ());
    let owner = Address::generate(&env);
    let admin = Address::generate(&env);
    let usdc = env.register_stellar_asset_contract_v2(admin).address();
    let asset = StellarAssetClient::new(&env, &usdc);
    asset.mint(&owner, &(10 * STROOPS));
    let buyers: [Address; 3] = [
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    ];
    for b in buyers.iter() {
        asset.mint(b, &(50 * STROOPS));
    }
    let c = OjaOrbitClient::new(&env, &id);
    c.init_merchant(&owner, &String::from_str(&env, "B"), &usdc);
    // 4 sales, 3 payers — still short of 5 sales
    c.pay_invoice(&owner, &buyers[0], &(20 * STROOPS), &1, &0, &0, &0);
    c.pay_invoice(&owner, &buyers[1], &(20 * STROOPS), &2, &0, &0, &0);
    c.pay_invoice(&owner, &buyers[2], &(20 * STROOPS), &3, &0, &0, &0);
    c.pay_invoice(&owner, &buyers[0], &(20 * STROOPS), &4, &0, &0, &0);
    assert_eq!(c.max_advance(&owner), 0);
    assert!(c.try_request_advance(&owner, &(10 * STROOPS)).is_err());
    c.pay_invoice(&owner, &buyers[1], &(20 * STROOPS), &5, &0, &0, &0);
    // volume = 100 USDC, 30% = 30, ladder rung 0 = 10 → cap 10
    assert_eq!(c.max_advance(&owner), 10 * STROOPS);
    let adv = c.request_advance(&owner, &(10 * STROOPS));
    assert_eq!(adv, 1);
    assert!(c.try_request_advance(&owner, &(10 * STROOPS)).is_err());
}

#[test]
fn funded_advance_splits_the_next_sale() {
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register(OjaOrbit, ());
    let owner = Address::generate(&env);
    let lender = Address::generate(&env);
    let buyer = Address::generate(&env);
    let extra1 = Address::generate(&env);
    let extra2 = Address::generate(&env);
    let admin = Address::generate(&env);
    let usdc = env.register_stellar_asset_contract_v2(admin).address();
    let asset = StellarAssetClient::new(&env, &usdc);
    for a in [&owner, &lender, &buyer, &extra1, &extra2] {
        asset.mint(a, &(500 * STROOPS));
    }
    let c = OjaOrbitClient::new(&env, &id);
    c.init_merchant(&owner, &String::from_str(&env, "C"), &usdc);
    let people = [&buyer, &extra1, &extra2, &buyer, &extra1];
    for (i, p) in people.iter().enumerate() {
        c.pay_invoice(&owner, p, &(20 * STROOPS), &(i as u64 + 1), &0, &0, &0);
    }
    let adv_id = c.request_advance(&owner, &(10 * STROOPS));
    let owner_before = TokenClient::new(&env, &usdc).balance(&owner);
    let lender_before = TokenClient::new(&env, &usdc).balance(&lender);
    assert!(c.try_fund_advance(&adv_id, &owner).is_err());
    c.fund_advance(&adv_id, &lender);
    assert_eq!(
        TokenClient::new(&env, &usdc).balance(&owner),
        owner_before + 10 * STROOPS
    );
    assert_eq!(
        TokenClient::new(&env, &usdc).balance(&lender),
        lender_before - 10 * STROOPS
    );
    // Next sale 50 USDC → 20% = 10 to lender, which clears principal+5% fee (10.5) partially
    c.pay_invoice(&owner, &extra2, &(50 * STROOPS), &99, &4_250_000, &1, &1);
    let receipt = c.receipt(&owner, &99);
    assert_eq!(receipt.to_lender, 10 * STROOPS);
    assert_eq!(receipt.to_merchant, 40 * STROOPS);
    let adv = c.advance(&adv_id);
    assert!(adv.funded);
    assert!(!adv.closed);
    assert_eq!(adv.repaid, 10 * STROOPS);
    assert_eq!(adv.total_due, 10 * STROOPS + fee_on(10 * STROOPS));
    assert!(c.try_receipt(&owner, &50).is_err());
}

#[test]
fn preview_quote_uses_the_ledger_clock() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_797_267_000);
    let id = env.register(OjaOrbit, ());
    let c = OjaOrbitClient::new(&env, &id);
    let prices = soroban_sdk::vec![
        &env,
        107_547_021_692_921,
        107_546_284_458_848,
        107_547_096_876_316,
        107_548_660_675_194,
        107_552_737_431_134,
    ];
    let times = soroban_sdk::vec![
        &env,
        1_797_267_000u64,
        1_797_266_700,
        1_797_266_400,
        1_797_266_100,
        1_797_265_800,
    ];
    assert_eq!(c.preview_quote(&1_600, &prices, &times), 17_207_535_501);
    env.ledger().set_timestamp(1_797_267_000 + 901);
    assert!(c.try_preview_quote(&1_600, &prices, &times).is_err());
}

#[soroban_sdk::contract]
struct MockFeed;

#[soroban_sdk::contractimpl]
impl MockFeed {
    pub fn prices(
        env: Env,
        _asset: ReflectorAsset,
        _records: u32,
    ) -> Option<soroban_sdk::Vec<PriceData>> {
        Some(soroban_sdk::vec![
            &env,
            PriceData {
                price: 107_547_021_692_921,
                timestamp: 1_797_267_000,
            },
            PriceData {
                price: 107_546_284_458_848,
                timestamp: 1_797_266_700,
            },
            PriceData {
                price: 107_547_096_876_316,
                timestamp: 1_797_266_400,
            },
            PriceData {
                price: 107_548_660_675_194,
                timestamp: 1_797_266_100,
            },
            PriceData {
                price: 107_552_737_431_134,
                timestamp: 1_797_265_800,
            },
        ])
    }
}

#[test]
fn quote_oracle_reads_the_feed() {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_797_267_000);
    let oracle = env.register(MockFeed, ());
    let id = env.register(OjaOrbit, ());
    let c = OjaOrbitClient::new(&env, &id);
    let quoted = c.quote_oracle(&oracle, &Symbol::new(&env, "EUR"), &1_600);
    assert_eq!(quoted, 17_207_535_501);
}

// Silence unused helper if the compiler keeps it.
#[allow(dead_code)]
fn _touch_setup_helpers() {
    let _ = setup;
    let _ = payers;
}
