import assert from "node:assert/strict"
import {
	feeOn,
	maxPrincipal,
	quoteUsdc,
	recomputeInvoice,
	repaySlice,
	STROOPS,
} from "./money.ts"

assert.equal(feeOn(10n * STROOPS), 5_000_000n)
assert.equal(repaySlice(100n, 10n), 10n)
assert.equal(repaySlice(50n * STROOPS, 10n * STROOPS + 500_000n), 10n * STROOPS)

assert.equal(
	maxPrincipal({
		saleCount: 4,
		uniquePayers: 3,
		completedAdvances: 0,
		totalReceived: 100n * STROOPS,
		openAdvance: false,
	}),
	0n,
)
assert.equal(
	maxPrincipal({
		saleCount: 5,
		uniquePayers: 3,
		completedAdvances: 0,
		totalReceived: 100n * STROOPS,
		openAdvance: false,
	}),
	10n * STROOPS,
)

assert.equal(quoteUsdc(4250n, 1600n, 0), (4250n * STROOPS + 1599n) / 1600n)
assert.throws(() => quoteUsdc(4250n, 1600n, 16 * 60 * 1000))

const good = recomputeInvoice(
	[
		{ qty: 2n, unit: 1500n },
		{ qty: 1n, unit: 1250n },
	],
	4250n,
)
assert.equal(good.ok, true)
const bad = recomputeInvoice([{ qty: 2n, unit: 1500n }], 9999n)
assert.equal(bad.ok, false)
assert.equal(bad.recomputed, 3000n)

console.log("money.test ok")
