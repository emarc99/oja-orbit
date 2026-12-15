# Òjà Orbit — Full Orbit build plan (Stellar Hacks)

**Status:** research plan approved in spirit; **wait until Dec 14** to scaffold. No scored application code until **2026-12-14 16:00 UTC**.  
**Hackathon:** [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · Deadline **2026-12-29 20:00 UTC** · Pool **$10k XLM**, top 10.  
**Rule that matters:** only work done during the submission window is scored. Idea reuse OK; **do not copy Solana Òjà code**. New repo, new contracts, new app.  
**Build quality bar:** best available models for hard subtasks; **unique multi-page UI** (user picks direction from mockups before day-1 CSS).

---

## 1. Product one-liner

**Òjà Orbit** is a merchant working-capital desk on Stellar: every USDC sale leaves an on-chain receipt; those receipts unlock a credit ladder; a lender funds an advance that **auto-repays from the next sales**; invoices can be priced in **NGN** via Reflector; an **x402-paid** AI endpoint extracts invoice fields and **code recomputes** amounts so the model cannot invent money.

Not invoice factoring (InvoFi / AnchorFlow / TrusTrove). Those tokenize B2B invoices for LP pools. We are **POS → receipts → ladder → self-repaying advance**, with Nigeria FX and agent-paid AI — your Òjà DNA on Soroban.

---

## 2. Judging map (win the 100)

| Criterion | Weight | How we max it |
|---|---|---|
| Working product | 30 | One happy path with live testnet tx hashes: sale → score → advance → repay split. README “How to run” in one command + Vercel link. |
| Innovation | 25 | Retail sale-backed credit + NGN oracle pricing + x402 AI with **AI proposes / code decides** — not another agent spend-card. |
| Market fit | 25 | Nigerian / African informal retail: think in NGN, settle USDC, unlock float between sales. |
| Code quality | 20 | Scaffold Stellar, typed clients, tests on credit math + oracle staleness, honest README (mocks listed). |

Ties go to **Working product**. Ship a sharp complete loop before extras polish.

---

## 3. Stack (verified Dec 2026)

| Layer | Choice | Why / source |
|---|---|---|
| Network | Stellar **Testnet**, Protocol **30 Bell** | Judges accept testnet; CLI 30.0.1, Soroban SDK 30.0.0, JS SDK 17.4.0 |
| Scaffold | `stellar scaffold init` | Official full-stack (contracts + TS clients + Vite/React) |
| Stablecoin | Testnet USDC SEP-41 `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | x402 docs |
| Fiat oracle | Reflector fiat pulse **testnet** `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` · symbol `NGN` · SEP-40 `lastprice` / `prices` | Reflector docs; Local402 uses median-of-5, reject >15 min stale, ceilDiv |
| x402 | OpenZeppelin Channels facilitator `https://channels.openzeppelin.com/x402/testnet` + API key | Official Stellar x402 docs |
| Wallet | Stellar Wallets Kit + **Varial** (auth-entry signing required for x402) | x402 compatible wallets list |
| AI | Gemini (or OpenAI) for extract only; **Zod/schema + arithmetic in code** | Writ / Òjà pattern |
| Optional fee UX | Smart Account Kit + OpenZeppelin Relayer later | Passkey / sponsored fees — after core loop works |

Crowded — do **not** lead with: plain x402 paywall, agent registry, ZK KYC, shielded pool, generic agent daily-cap card (Agent Card / Beaver402 / ACAN already own that story).

---

## 4. Must-have features (your 1–5, all required)

### F1 — USDC sale → on-chain receipt
- `init_merchant(owner, name, usdc)`
- `pay_invoice(merchant, payer, amount, invoice_id)` → `Receipt` storage; bump `sale_count`, `total_received`, unique-payer ring (last N payers)
- Reject: self-pay (`payer == owner`), duplicate `invoice_id`, amount ≤ 0

### F2 — Credit ladder from on-chain history
Port **logic**, not code, from Òjà `credit.ts`:
- Ladder caps: `[10, 25, 50, 100]` USDC by `completed_advances`
- Volume cap: `floor(total_received * 0.30)`
- Gates: `sale_count ≥ 5`, `unique_payers ≥ 3`, no open advance
- Score: sales / customers / active days / volume / completed advances (display only; **eligibility is the gates**)
- Wash-trade defence: reject self-pay on-chain; UI flags linked payers if we can cheaply detect (optional stretch)

### F3 — Advance + auto-split repay
- `request_advance(merchant, principal)` — assert `principal ≤ min(ladder, volume_cap)` on-chain
- `fund_advance(advance, lender)` — USDC lender → merchant; status `Active`
- On each subsequent `pay_invoice`: transfer `repay_bps` (e.g. 2000 = 20%) of sale to lender until `repaid ≥ total_due`; then close advance, `completed_advances++`
- Fee_bps (e.g. 500) baked into `total_due`

### F4 — NGN pricing via Reflector (definite)
- Invoice UI: merchant enters **NGN**; server/contract quotes USDC
- Read Reflector fiat oracle: `Asset::Other("NGN")`, **median of last 5** `prices`, reject if newest timestamp older than 15 minutes (Local402 pattern)
- Round **up** (ceilDiv) so merchant never under-receives
- Store on receipt: `ngn_amount`, `fx_rate`, `oracle_ts`, `oracle_id`
- Client re-derives quote and refuses >2% overcharge (Local402 client pattern)

### F5 — x402 AI invoice extract (definite)
- `POST /api/extract` behind x402 **exact** USDC (or EURC if facilitator supports — default USDC for simplicity)
- Body: image or text of invoice → Gemini returns candidate fields
- **Code decides:** parse numbers with regex/decimal lib; recompute line totals; reject if model total ≠ recomputed; only then offer “create invoice / pay”
- Facilitator: OZ Channels testnet; settle before running Gemini (pay-then-compute)
- Demo: curl + Varial browser pay path

---

## 5. “More!!!” — high-leverage extras (ordered)

Do these **after** F1–F5 happy path is on-chain. Each is one mixtape checkbox for judges.

| Priority | Extra | Why |
|---|---|---|
| M1 | **Attack panel** | Buttons that *fail*: double-pay, self-pay, advance over cap, stale NGN quote, AI total mismatch. Judges love “what we refuse.” |
| M2 | **Demo fixtures** | Seed script: 5+ sales from ≥3 payers so credit unlocks in &lt;2 minutes for a judge. |
| M3 | **Stellar Registry** publish | “Verified source” badge — Ideas tab mild prompt. |
| M4 | **Dual-oracle freshness note** | Optional second read (RedStone USDC/USD sanity) — never trust one feed for money moves (docs warn this). |
| M5 | **Smart Account / sponsored fees** | Merchant demo without XLM for fees — only if core is solid by day 10. |
| M6 | **CCTP “arrive with USDC”** | Stretch only; do not block submission. |
| Skip | Full Blend borrow against SAFO, confidential tokens, ML-DSA | Moonshots; kill Working score. |

---

## 6. Architecture

```
┌──────────────────────────── UI (Scaffold Stellar / Next or Vite) ────────────────────────────┐
│ Merchant desk │ Customer pay │ Credit panel │ Advance │ Attack panel │ Extract (x402)     │
└──────────┬───────────────────────┬───────────────────────┬──────────────────────────────────┘
           │                       │                       │
           ▼                       ▼                       ▼
   Soroban oja_orbit          Reflector fiat          Next API routes
   Merchant / Receipt /       NGN → USDC quote        /api/quote-ngn
   Advance                    (median-5, stale)       /api/extract (x402 → Gemini → recompute)
           │
           ▼
   Testnet USDC SEP-41
```

**Contracts (keep small — 1 crate preferred):**
- Storage: `Merchant`, `Receipt` (keyed by merchant+invoice_hash), `Advance`
- Entrypoints: `init_merchant`, `pay_invoice`, `request_advance`, `fund_advance`, maybe `close_advance` if needed
- Auth: `owner.require_auth()` / `payer.require_auth()` / `lender.require_auth()` per Stellar auth model
- Token: OpenZeppelin or SAC client `transfer` USDC

**App:**
- Prefer Scaffold Stellar frontend *or* Next.js if x402 seller templates fit better — pick one on day 1 and stick
- Env: `GEMINI_API_KEY`, `X402_FACILITATOR_URL`, OZ Channels API key, contract IDs

---

## 6b. UI / UX (must be distinctive)

**Bar:** multi-page, high-craft product UI — not a generic crypto dashboard. First viewport is one composition: brand-first, one headline, one line, one CTA group, one dominant visual. No hero cards, no pill clusters, no purple/glow defaults.

**Pages (minimum):**
| Route | Job |
|---|---|
| `/` | Brand + pitch + CTA into desk |
| `/desk` | Create / list invoices; USDC pay; NGN quote |
| `/credit` | Ladder, gates, score breakdown |
| `/advance` | Request / fund / live repay split |
| `/extract` | x402 AI invoice extract + recompute verdict |
| `/attack` | Intentional failure demos |

**Design directions (pick one before CSS on Dec 14):**
| ID | Name | Vibe |
|---|---|---|
| **A** | Night market | Full-bleed Lagos evening market, amber lights, cream display type on charcoal |
| **B** | Thermal receipt | Mint fiscal paper, stamp typography, forest + ink |
| **C** | Atlantic trade desk | Teal/navy + sand-gold, serious fintech trade routes |
| **D** | Concrete market hall | Daylight concrete, electric lime accent, multi-screen system |

Mockups live under the agent assets folder (`oja-orbit-ui-*.jpg`). User chooses A/B/C/D (or hybrid) before scaffold day-1 theming.

**Motion (ship ≥2–3):** orbit arc on brand, ladder rung unlock, repay-split amount animation.

**Models:** use strongest available for contract correctness, credit math, oracle edge cases, and UI implementation passes; image/mockup gen for direction lock only.

---

## 7. Differentiation vs existing Stellar invoice projects

| Project | What it is | We are different because |
|---|---|---|
| InvoFi / AnchorFlow / TrusTrove | B2B invoice → LP advance / escrow | We score **retail sale receipts**, not buyer-accepted invoices |
| Local402 | Local FX x402 checkout | We add **credit ladder + auto-repay desk** |
| Agent Card / Beaver402 | Agent spend limits | We are **merchant float**, not agent card |

Pitch sentence: *“Sales on Stellar become credit; credit becomes an advance that pays itself back — priced in Naira, checked by code, payable by agents.”*

---

## 8. 15-day schedule (score work starts Dec 14)

| Days (UTC) | Focus | Exit criteria |
|---|---|---|
| **Pre (13th)** | Toolchain only: CLI 30, Rust, scaffold empty, Varial, testnet funded, OZ Channels key, Gemini key | No app logic |
| **14–15** | Scaffold + `Merchant`/`Receipt` + `pay_invoice` + USDC transfers | Sale tx hash in README |
| **16–17** | Advance request/fund + repay split on next sale | Full credit loop on-chain |
| **18–19** | Reflector NGN quote (median-5, stale, ceil) + UI NGN invoice | Receipt stores NGN + rate |
| **20–21** | x402 `/api/extract` + Gemini + recompute + attack cases for AI | Paid extract returns verified fields |
| **22–23** | Attack panel + demo seed + polish UX + Registry | Judge can break things safely |
| **24–26** | Tests, README / AGENTS.md, Vercel deploy, screen recording (optional) | Clone-and-run works |
| **27–28** | Buffer / Smart Account if ahead | No new scope |
| **29** | Final submit on DoraHacks before 20:00 UTC | Contract IDs + txs linked |

---

## 9. Demo script (≤3 min, optional video)

1. Merchant priced in **₦**, Reflector rate shown  
2. Customer pays USDC → receipt on explorer  
3. After fixtures: credit score + max advance  
4. Lender funds advance → merchant balance up  
5. Next sale: UI shows split to lender  
6. x402: agent/curl pays micro-USDC → AI extract → code rejects forged total → accepts good invoice  
7. Attack panel: self-pay / double-pay / over-advance fail on-chain  

---

## 10. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Reflector testnet fiat sparse / stale | Median-5 + clear error; fallback demo mode flagged in README if feed down |
| x402 wallet auth-entry friction | Document Varial; provide curl + server-side test keypair path for judges |
| Scope explosion | M5–M6 only after F1–F5 green |
| “Prior work” accusation | New repo `oja-orbit`, no Solana file copies; README cites inspiration only |
| InvoFi confusion | README section “Not invoice factoring” |

---

## 11. Prep checklist before Dec 14 16:00 UTC

- [ ] Install Stellar CLI 30.0.1, Rust, Node 22+  
- [ ] `stellar keys generate` / fund testnet  
- [ ] Create empty GitHub repo `oja-orbit` (no code yet, or LICENSE only)  
- [ ] OZ Channels testnet API key  
- [ ] Gemini API key in local `.env` (never commit)  
- [ ] Install Varial; confirm auth-entry signing  
- [ ] Join [Stellar Hacks Telegram](https://t.me/+xbR70co9lYU1YmQx)  
- [ ] Skim [Stellar Skills](https://skills.stellar.org/) / Raven MCP for agent assist  

---

## 12. Decision gate

**Locked:** wait until **2026-12-14 16:00 UTC** to scaffold scored code.  
**Open until then:** pick UI direction **A / B / C / D** (or name a hybrid). Optional: run prep checklist (CLI / keys / empty repo) with zero app logic.
