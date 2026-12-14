import {
	createContext,
	useContext,
	useMemo,
	useState,
	type ReactNode,
} from "react"
import {
	feeOn,
	maxPrincipal,
	repaySlice,
	STROOPS,
	type Line,
	recomputeInvoice,
} from "./money"

export type Sale = {
	id: number
	payer: string
	gross: bigint
	toLender: bigint
	toMerchant: bigint
	ngn: bigint
}

export type Advance = {
	id: number
	principal: bigint
	totalDue: bigint
	repaid: bigint
	lender: string
	funded: boolean
	closed: boolean
}

type Desk = {
	sales: Sale[]
	payers: string[]
	advances: Advance[]
	openId: number
	completed: number
	nextId: number
}

const empty: Desk = {
	sales: [],
	payers: [],
	advances: [],
	openId: 0,
	completed: 0,
	nextId: 1,
}

type Api = {
	desk: Desk
	totalReceived: bigint
	cap: bigint
	pay: (payer: string, gross: bigint, ngn: bigint) => string
	request: (principal: bigint) => string | number
	fund: (lender: string) => string
	extract: (lines: Line[], modelTotal: bigint) => { ok: boolean; recomputed: bigint }
	reset: () => void
}

const Ctx = createContext<Api | null>(null)

export function OrbitProvider({ children }: { children: ReactNode }) {
	const [desk, setDesk] = useState<Desk>(empty)

	const api = useMemo<Api>(() => {
		const totalReceived = desk.sales.reduce((s, sale) => s + sale.gross, 0n)
		const cap = maxPrincipal({
			saleCount: desk.sales.length,
			uniquePayers: desk.payers.length,
			completedAdvances: desk.completed,
			totalReceived,
			openAdvance: desk.openId !== 0,
		})

		return {
			desk,
			totalReceived,
			cap,
			pay(payer, gross, ngn) {
				if (!payer.trim()) return "Payer name required"
				if (payer.trim().toLowerCase() === "merchant") return "Self-pay rejected"
				if (gross <= 0n) return "Amount must be positive"
				setDesk((prev) => {
					const open = prev.advances.find((a) => a.id === prev.openId)
					let toLender = 0n
					let advances = prev.advances
					let openId = prev.openId
					let completed = prev.completed
					if (open?.funded && !open.closed) {
						toLender = repaySlice(gross, open.totalDue - open.repaid)
						advances = prev.advances.map((a) => {
							if (a.id !== open.id) return a
							const repaid = a.repaid + toLender
							const closed = repaid >= a.totalDue
							if (closed) {
								openId = 0
								completed += 1
							}
							return { ...a, repaid, closed }
						})
					}
					const sale: Sale = {
						id: prev.nextId,
						payer: payer.trim(),
						gross,
						toLender,
						toMerchant: gross - toLender,
						ngn,
					}
					const payers = prev.payers.includes(sale.payer)
						? prev.payers
						: [...prev.payers, sale.payer]
					return {
						...prev,
						sales: [sale, ...prev.sales],
						payers,
						advances,
						openId,
						completed,
						nextId: prev.nextId + 1,
					}
				})
				return `Recorded ${usdc(gross)} USDC`
			},
			request(principal) {
				if (cap === 0n) return "Gates closed: 5 sales, 3 payers, no open advance"
				if (principal <= 0n || principal > cap) return "Over the credit cap"
				const id = desk.nextId
				setDesk((prev) => ({
					...prev,
					openId: id,
					nextId: prev.nextId + 1,
					advances: [
						{
							id,
							principal,
							totalDue: principal + feeOn(principal),
							repaid: 0n,
							lender: "",
							funded: false,
							closed: false,
						},
						...prev.advances,
					],
				}))
				return id
			},
			fund(lender) {
				const open = desk.advances.find((a) => a.id === desk.openId)
				if (!open || open.funded) return "No unfunded advance"
				if (!lender.trim()) return "Lender required"
				setDesk((prev) => ({
					...prev,
					advances: prev.advances.map((a) =>
						a.id === open.id ? { ...a, funded: true, lender: lender.trim() } : a,
					),
				}))
				return "Funded"
			},
			extract(lines, modelTotal) {
				return recomputeInvoice(lines, modelTotal)
			},
			reset() {
				setDesk(empty)
			},
		}
	}, [desk])

	return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useOrbit() {
	const ctx = useContext(Ctx)
	if (!ctx) throw new Error("OrbitProvider missing")
	return ctx
}

export function usdc(stroops: bigint): string {
	const whole = stroops / STROOPS
	const frac = (stroops % STROOPS).toString().padStart(7, "0").replace(/0+$/, "")
	return frac ? `${whole}.${frac}` : `${whole}`
}

export function parseUsdc(input: string): bigint {
	const [w, f = ""] = input.trim().split(".")
	const frac = (f + "0000000").slice(0, 7)
	return BigInt(w || "0") * STROOPS + BigInt(frac)
}
