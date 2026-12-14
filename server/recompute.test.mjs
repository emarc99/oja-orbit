import assert from "node:assert/strict"
import { parseModelJson, recompute } from "./recompute.mjs"

const good = recompute(
  [
    { qty: 2, unit: 1500 },
    { qty: 1, unit: 1250 },
  ],
  4250,
)
assert.equal(good.ok, true)
assert.equal(good.recomputed, "4250")

const forged = recompute([{ qty: 2, unit: 1500 }], 9999)
assert.equal(forged.ok, false)
assert.equal(forged.recomputed, "3000")

const parsed = parseModelJson('noise {"lines":[{"qty":"2","unit":"10"}],"total":"20"} tail')
assert.equal(recompute(parsed.lines, parsed.total).ok, true)

assert.equal(recompute([], 0).ok, false)
console.log("recompute.test ok")
