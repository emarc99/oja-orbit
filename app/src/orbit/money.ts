/** Mirrors contracts/oja_orbit/src/credit.rs. Amounts are stroops unless named whole USDC. */

export const STROOPS = 10_000_000n
export const MIN_SALES = 5
export const MIN_PAYERS = 3
export const VOLUME_BPS = 3_000n
export const REPAY_BPS = 2_000n
export const FEE_BPS = 500n
export const BPS = 10_000n
export const STALE_MS = 15 * 60 * 1000

export function ladderCapUsdc(completed: number): bigint {
	if (completed <= 0) return 10n
	if (completed === 1) return 25n
	if (completed === 2) return 50n
	return 100n
}

export function volumeCap(totalReceived: bigint): bigint {
	return (totalReceived * VOLUME_BPS) / BPS
}

export function feeOn(principal: bigint): bigint {
	return (principal * FEE_BPS) / BPS
}

export function repaySlice(sale: bigint, remaining: bigint): bigint {
	if (sale <= 0n || remaining <= 0n) return 0n
	const slice = (sale * REPAY_BPS) / BPS
	return slice < remaining ? slice : remaining
}

export function maxPrincipal(input: {
	saleCount: number
	uniquePayers: number
	completedAdvances: number
	totalReceived: bigint
	openAdvance: boolean
}): bigint {
	if (
		input.saleCount < MIN_SALES ||
		input.uniquePayers < MIN_PAYERS ||
		input.openAdvance
	) {
		return 0n
	}
	const ladder = ladderCapUsdc(input.completedAdvances) * STROOPS
	const vol = volumeCap(input.totalReceived)
	return ladder < vol ? ladder : vol
}

/** Reflector `prices` are 14-decimal, newest first. USDC has 7 decimals. */
export const PRICE_TO_STROOPS = 10_000_000n
export const STALE_SECS = 900

export function quoteFromFeed(
	amount: bigint,
	prices: bigint[],
	timestamps: bigint[],
	now: bigint,
): bigint {
	if (amount <= 0n || prices.length < 5 || timestamps.length < 5) {
		throw new Error("Need five positive prices")
	}
	const sample = prices.slice(0, 5)
	const times = timestamps.slice(0, 5)
	if (sample.some((price) => price <= 0n)) throw new Error("Non-positive price")
	const newest = times.reduce((max, ts) => (ts > max ? ts : max), 0n)
	if (newest > now + 120n) throw new Error("Oracle timestamp is in the future")
	if (now - newest > BigInt(STALE_SECS)) throw new Error("NGN quote is stale")
	const sorted = [...sample].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
	const median = sorted[2]
	return (amount * median + PRICE_TO_STROOPS - 1n) / PRICE_TO_STROOPS
}

/** NGN major units and NGN-per-USDC (both integers). Returns USDC stroops, rounded up. */
export function quoteUsdc(ngn: bigint, ngnPerUsdc: bigint, oracleAgeMs: number): bigint {
	if (ngn <= 0n) throw new Error("NGN amount must be positive")
	if (ngnPerUsdc <= 0n) throw new Error("FX rate missing")
	if (oracleAgeMs > STALE_MS) throw new Error("NGN quote is stale")
	const num = ngn * STROOPS
	return (num + ngnPerUsdc - 1n) / ngnPerUsdc
}

export type Line = { qty: bigint; unit: bigint }

/** Model proposes a total. Code recomputes. Mismatch is a hard reject. */
export function recomputeInvoice(lines: Line[], modelTotal: bigint): {
	ok: boolean
	recomputed: bigint
} {
	const recomputed = lines.reduce((sum, line) => sum + line.qty * line.unit, 0n)
	return { ok: recomputed === modelTotal, recomputed }
}
