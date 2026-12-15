import { MIN_PAYERS, MIN_SALES } from "../sash/money"
import { usdc, useSash } from "../sash/store"

export default function Credit() {
	const sash = useSash()
	return (
		<section className="panel">
			<h2>Credit ladder</h2>
			<p>
				{sash.desk.sales.length} sales · {sash.desk.payers.length} payers · {sash.desk.completed} advances
				closed
			</p>
			<p className="mono">Volume {usdc(sash.totalReceived)} USDC · max advance {usdc(sash.cap)} USDC</p>
			<p>
				Gates: at least {MIN_SALES} sales and {MIN_PAYERS} payers, then the smaller of the rung (10 / 25 / 50 /
				100) and 30% of volume.
			</p>
		</section>
	)
}
