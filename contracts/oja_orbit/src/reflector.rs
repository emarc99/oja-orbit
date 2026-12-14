use soroban_sdk::{contractclient, contracttype, Address, Symbol, Vec};

/// Wire shape of Reflector's SEP-40 `Asset`. The Rust name is local.
/// Variant names `Stellar` and `Other` are what the call encodes.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ReflectorAsset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "ReflectorClient")]
pub trait Reflector {
    fn prices(asset: ReflectorAsset, records: u32) -> Option<Vec<PriceData>>;
}
