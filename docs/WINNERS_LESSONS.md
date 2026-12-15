# What Stellar Hacks winners teach (Full Orbit prep)

Sources: Scaffold Stellar Hackathon (2025), Swaps & Vaults / PaltaLabs, Real-World ZK (2026). Full Orbit opens 2026-12-14 16:00 UTC — only in-window code is scored.

## Patterns that place

1. **Working product first** — clone, one command, live testnet IDs/hashes. Ties go to Working (30).
2. **Scaffold Stellar + Wallets Kit** — repeated across Scaffold winners (Splicers, No Loss Lottery, Streamr, SecureFlow).
3. **One sharp thesis** — not a mixtape dump. Compose 2–3 mixtape tracks max (we: receipts + Reflector NGN + x402 AI recompute).
4. **Honest README** — mocks listed; unfinished called out.
5. **Stablecoin money paths** — Streamr (streams), SecureFlow (escrow), SAMPLED (instant pay), Afri Assets (NG market). Retail USDC + NGN fits.
6. **Avoid crowded ZK/privacy lead** unless that’s the whole product (Wraith et al. already own that lane).

## Closest cousins to Òjà Orbit

| Project | Overlap | Differentiation |
|---|---|---|
| SecureFlow | Escrow / milestone money | We are **sale-receipt credit ladder**, not freelancer escrow |
| Streamr | Stablecoin payment UX | We add **credit + auto-repay**, not subscriptions |
| Afri Assets | Nigeria / Scaffold | We are working capital from POS sales, not RWA tokenization |
| InvoFi / AnchorFlow (Full Orbit field) | Invoice advance | We score **retail receipts**, not B2B invoice factoring |

## Non-negotiables for this repo

- New Soroban contracts — **do not copy** Solana `oja` source
- Testnet USDC SEP-41 + Reflector NGN median-5 + x402 extract with **code recompute**
- Multi-page UI: A landing + D app
- Atomic commits; deployable demo path
