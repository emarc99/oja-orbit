/** Model proposes lines and a total. Only the recomputed sum can be accepted. */

export function recompute(lines, modelTotal) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { ok: false, recomputed: null, reason: "no lines" }
  }
  let recomputed = 0n
  for (const line of lines) {
    const qty = BigInt(line.qty)
    const unit = BigInt(line.unit)
    if (qty <= 0n || unit < 0n) {
      return { ok: false, recomputed: null, reason: "bad line" }
    }
    recomputed += qty * unit
  }
  const claimed = BigInt(modelTotal)
  return {
    ok: claimed === recomputed,
    recomputed: recomputed.toString(),
    claimed: claimed.toString(),
    reason: claimed === recomputed ? "match" : "model total does not match recomputed lines",
  }
}

export function parseModelJson(text) {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start < 0 || end <= start) throw new Error("model did not return JSON")
  const parsed = JSON.parse(text.slice(start, end + 1))
  if (!Array.isArray(parsed.lines) || parsed.total === undefined) {
    throw new Error("model JSON missing lines or total")
  }
  return parsed
}
