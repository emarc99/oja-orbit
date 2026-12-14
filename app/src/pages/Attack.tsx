import { quoteUsdc } from "../orbit/money"
import { parseUsdc, useOrbit } from "../orbit/store"

export default function Attack() {
	const orbit = useOrbit()
	const [log, setLog] = useState<string[]>([])

	function push(line: string) {
		setLog((prev) => [line, ...prev].slice(0, 8))
	}

	return (
		<section className="panel">
			<h2>Attack</h2>
			<p>These actions are supposed to fail.</p>
			<div className="row">
				<button type="button" onClick={() => push(String(orbit.pay("merchant", parseUsdc("1"), 0n)))}>
					Self-pay
				</button>
				<button type="button" onClick={() => push(String(orbit.request(parseUsdc("1000"))))}>
					Advance over cap
				</button>
				<button
					type="button"
					onClick={() => {
						try {
							quoteUsdc(1000n, 1600n, 20 * 60 * 1000)
							push("stale quote was accepted")
						} catch (err) {
							push(err instanceof Error ? err.message : "stale")
						}
					}}
				>
					Stale NGN quote
				</button>
				<button
					type="button"
					onClick={() => {
						const verdict = orbit.extract([{ qty: 1n, unit: 10n }], 99n)
						push(verdict.ok ? "mismatch accepted" : `mismatch rejected, recomputed ${verdict.recomputed}`)
					}}
				>
					Forged total
				</button>
				<button type="button" onClick={() => orbit.reset()}>
					Reset desk
				</button>
			</div>
			<ul>
				{log.map((line) => (
					<li key={line} className="fail">
						{line}
					</li>
				))}
			</ul>
		</section>
	)
}
