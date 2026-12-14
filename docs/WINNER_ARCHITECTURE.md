# Winner architecture brief (local — not committed until you say)

Researched after [Study Stellar hack winners](ed9ad27a-f0ae-4db2-9a62-11e47d194bb6) failed (Opus weekly cap). Sources: SecureFlow README, No Loss Lottery README, Scaffold docs (2026), DoraHacks ZK / Swaps recaps.

## 1. Layout winners share

```
project/
  contracts/          # Rust Wasm crates
  app/                # Vite frontend (React or Svelte)
  app-lib/            # wallet + generated clients (don't hand-edit clients/)
  scaffold.yml        # networks, accounts, contracts
  Cargo.toml          # workspace
  package.json
  README.md           # How to run + honest mocks
```

Scaffold: `stellar scaffold init <path> --template react -y` (or interactive). Protocol note: Scaffold CLI changelog last listed Protocol **29** upgrade; Full Orbit expects Protocol **30** — pin `stellar` **30.0.1** and verify `scaffold doctor` / SDK versions on day 1.

## 2. README patterns judges reward

- One-line what + who
- Live demo URL if any
- **How to run** (install → env → one command)
- Contract IDs / sample tx hashes on testnet
- Explicit function list (No Loss Lottery style) or architecture diagram
- Honest limits (undeployed paths, mocks)

## 3. Contract / test style

- Small surface: status machines + auth + token transfers (lottery statuses; escrow milestones)
- Timelocks / gates so public callables aren't abuseable
- Prefer focused unit tests over sprawling integration theater
- USDC (or pool) as the money path — not vanity tokens only

## 4. Wallet / UI stack

- **Stellar Wallets Kit** (winners required it in Scaffold hack)
- Scaffold `app-lib` wallet helpers
- Vite + React (default path for us: A landing + D app pages)

## 5. Mistakes to avoid (Full Orbit)

- Leading with bare x402 / agent spend-card / ZK privacy (crowded; ZK already had a whole hack)
- Inflated claims without cloneable proof
- Pre-window scored logic if §4.3 is enforced strictly
- Copying Solana Òjà sources
- Fake / borrowed on-chain evidence → DQ

## 6. Day-1 commands (Windows PowerShell, after window open)

```powershell
$env:Path = "$env:USERPROFILE\bin\stellar-30;" + $env:Path
stellar version   # expect 30.0.1
# from parent of app root, or into empty scored dir — do NOT overwrite docs/design without care
stellar scaffold init . --template react --package-manager npm -y
# then add crate oja_orbit under contracts/, wire scaffold.yml
```

Contract crate name: `oja_orbit`. Client key in `scaffold.yml`: e.g. `oja-orbit` → `ojaOrbit` export.

## 7. Reflector / x402 gotchas (testnet)

- Reflector fiat pulse testnet: median-of-5, reject stale (>15 min), **ceil** NGN→USDC
- x402: OZ Channels facilitator + **Varial** (auth-entry signing); Freighter rename
- Testnet USDC SEP-41 ID from current x402 docs — re-verify at deploy time
- No DB required for core loop; optional later for extract logs only (keep mocks listed)

## Differentiator vs SecureFlow / Streamr

SecureFlow = freelancer escrow. Streamr = payment streams. We = **retail sale receipts → credit ladder → auto-repay advance** + NGN oracle + x402 AI with code recompute.
