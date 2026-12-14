import { useState } from "react"
import type { Line } from "../orbit/money"
import { useOrbit } from "../orbit/store"

export default function Extract() {
	const orbit = useOrbit()
	const [raw, setRaw] = useState("2 x 1500\n1 x 1250")
	const [model, setModel] = useState("4250")
	const [note, setNote] = useState("")

	function run() {
		const lines: Line[] = raw
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const [qty, unit] = line.toLowerCase().split("x")
				return { qty: BigInt(qty.trim()), unit: BigInt(unit.trim()) }
			})
		const verdict = orbit.extract(lines, BigInt(model))
		setNote(
			verdict.ok
				? `Accepted. Recomputed ${verdict.recomputed}.`
				: `Rejected. Model said ${model}, code recomputed ${verdict.recomputed}.`,
		)
	}

	return (
		<section className="panel">
			<h2>Extract</h2>
			<p>The model may propose a total. The amount that can be invoiced is the recomputed line sum.</p>
			<div className="row">
				<label>
					Lines
					<textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={5} />
				</label>
				<label>
					Model total
					<input value={model} onChange={(e) => setModel(e.target.value)} />
				</label>
				<button type="button" onClick={run}>
					Recompute
				</button>
			</div>
			{note ? <p className={note.startsWith("Rejected") ? "fail" : "ok"}>{note}</p> : null}
		</section>
	)
}
