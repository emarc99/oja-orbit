import { useState } from "react"
import { quoteUsdc, STALE_MS } from "../orbit/money"
import { usdc, useOrbit } from "../orbit/store"

export default function Desk() {
	const orbit = useOrbit()
	const [payer, setPayer] = useState("Aisha")
	const [ngn, setNgn] = useState("4250")
	const [rate, setRate] = useState("1600")
	const [age, setAge] = useState("2")
	const [note, setNote] = useState("")

	function record() {
		try {
			const ageMs = Number(age) * 60 * 1000
			const quoted = quoteUsdc(BigInt(ngn), BigInt(rate), ageMs)
			setNote(orbit.pay(payer, quoted, BigInt(ngn)))
		} catch (err) {
			setNote(err instanceof Error ? err.message : "Quote failed")
		}
	}

	return (
		<>
			<section className="panel">
				<h2>Merchant desk</h2>
				<p>
					This box uses a manual NGN-per-USDC rate. Reflector testnet fiat has no NGN price
					(`lastprice` returns null). Mainnet NGN does exist. The rate here is not a live
					oracle read. A stale manual age still refuses the quote after {STALE_MS / 60000} minutes.
				</p>
				<div className="row">
					<label>
						Payer
						<input value={payer} onChange={(e) => setPayer(e.target.value)} />
					</label>
					<label>
						NGN
						<input value={ngn} onChange={(e) => setNgn(e.target.value)} />
					</label>
					<label>
						NGN per USDC
						<input value={rate} onChange={(e) => setRate(e.target.value)} />
					</label>
					<label>
						Quote age (min)
						<input value={age} onChange={(e) => setAge(e.target.value)} />
					</label>
					<button type="button" onClick={record}>
						Record sale
					</button>
				</div>
				{note ? <p className={note.includes("stale") || note.includes("rejected") ? "fail" : "ok"}>{note}</p> : null}
			</section>
			<section className="panel">
				<h2>Receipts</h2>
				<table>
					<thead>
						<tr>
							<th>Id</th>
							<th>Payer</th>
							<th>USDC</th>
							<th>Lender</th>
							<th>Merchant</th>
						</tr>
					</thead>
					<tbody>
						{orbit.desk.sales.map((sale) => (
							<tr key={sale.id}>
								<td className="mono">{sale.id}</td>
								<td>{sale.payer}</td>
								<td className="mono">{usdc(sale.gross)}</td>
								<td className="mono">{usdc(sale.toLender)}</td>
								<td className="mono">{usdc(sale.toMerchant)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</section>
		</>
	)
}
