import express from "express"
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server"
import { paymentMiddleware } from "@x402/express"
import { ExactStellarScheme } from "@x402/stellar/exact/server"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseModelJson, recompute } from "./recompute.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=")
      return [line.slice(0, i), line.slice(i + 1)]
    }),
)

const PORT = Number(process.env.PORT ?? 4021)
const PAY_TO = process.env.PAY_TO ?? "GAVOGGBZQSU5AVYWWRZSXL3GYG3DCKEHPCC6KDTMQXHDRAZONE3DLF7U"
const FACILITATOR_URL = env.X402_FACILITATOR_URL
const API_KEY = env.X402_API_KEY
const GEMINI_API_KEY = env.GEMINI_API_KEY

if (!API_KEY || !FACILITATOR_URL || !GEMINI_API_KEY) {
  throw new Error("Missing X402 or GEMINI env")
}

const supported = await fetch(`${FACILITATOR_URL}/supported`, {
  headers: { Authorization: `Bearer ${API_KEY}` },
})
if (!supported.ok) {
  throw new Error(`Facilitator /supported returned ${supported.status}`)
}

const facilitator = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
  createAuthHeaders: async () => {
    const headers = { Authorization: `Bearer ${API_KEY}` }
    return { verify: headers, settle: headers, supported: headers }
  },
})

const resourceServer = new x402ResourceServer(facilitator).register(
  "stellar:testnet",
  new ExactStellarScheme(),
)

const app = express()
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*")
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, PAYMENT-SIGNATURE")
  res.setHeader("Access-Control-Expose-Headers", "PAYMENT-REQUIRED")
  if (req.method === "OPTIONS") {
    res.sendStatus(204)
    return
  }
  next()
})
app.use(express.json({ limit: "1mb" }))
app.get("/", (_req, res) => {
  res.json({
    route: "POST /extract",
    price: "$0.01",
    network: "stellar:testnet",
    payTo: PAY_TO,
    note: "Unpaid calls get 402. The model proposes lines. Code recomputes the total.",
  })
})

app.use(
  paymentMiddleware(
    {
      "POST /extract": {
        accepts: {
          scheme: "exact",
          price: "$0.01",
          network: "stellar:testnet",
          payTo: PAY_TO,
        },
        description: "Extract invoice lines. Code recomputes the total before it is accepted.",
        mimeType: "application/json",
      },
    },
    resourceServer,
  ),
)

app.post("/extract", async (req, res) => {
  const text = String(req.body?.text ?? "")
  if (!text.trim()) {
    res.status(400).json({ ok: false, reason: "text required" })
    return
  }
  try {
    const model = await geminiExtract(text)
    const verdict = recompute(model.lines, model.total)
    res.json({
      ok: verdict.ok,
      lines: model.lines,
      claimed: verdict.claimed,
      recomputed: verdict.recomputed,
      reason: verdict.reason,
    })
  } catch (err) {
    res.status(502).json({ ok: false, reason: err instanceof Error ? err.message : "extract failed" })
  }
})

async function geminiExtract(text) {
  const prompt = [
    "Extract invoice line items from the text.",
    "Return JSON only: {\"lines\":[{\"qty\":number,\"unit\":number}],\"total\":number}.",
    "qty and unit are integers. total is the model's sum. Do not add prose.",
    text,
  ].join("\n")
  let response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    },
  )
  if (response.status === 503) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
      },
    )
  }
  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`)
  }
  const body = await response.json()
  const raw = body.candidates?.[0]?.content?.parts?.[0]?.text ?? ""
  return parseModelJson(raw)
}

app.listen(PORT, () => {
  console.log(`extract listening on http://localhost:${PORT}/extract`)
})
