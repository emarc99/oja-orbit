import { useState } from "react"
import { parseUsdc, usdc, useOrbit } from "../orbit/store"

export default function Advance() {
	const orbit = useOrbit()
	const [principal, setPrincipal] = useState("10")
	const [lender, setLender] = useState("Pool")
	const [note, setNote] = useState("")
	const open = orbit.desk.advances.find((a) => a.id === orbit.desk.openId)

	return (
		<section className="panel">
			<h2>Advance</h2>
			<p className="mono">Cap {usdc(orbit.cap)} USDC</p>
			<div className="row">
				<label>
					Principal USDC
					<input value={principal} onChange={(e) => setPrincipal(e.target.value)} />
				</label>
				<button
					type="button"
					onClick={() => {
						const result = orbit.request(parseUsdc(principal))
						setNote(typeof result === "number" ? `Requested #${result}` : result)
					}}
				>
					Request
				</button>
				<label>
					Lender
					<input value={lender} onChange={(e) => setLender(e.target.value)} />
				</label>
				<button type="button" onClick={() => setNote(orbit.fund(lender))}>
					Fund
				</button>
			</div>
			{note ? <p>{note}</p> : null}
			{open ? (
				<p className="mono">
					#{open.id} due {usdc(open.totalDue)} repaid {usdc(open.repaid)}{" "}
					{open.funded ? `funded by ${open.lender}` : "unfunded"}
					{open.closed ? " · closed" : ""}
				</p>
			) : (
				<p>No open advance.</p>
			)}
		</section>
	)
}
