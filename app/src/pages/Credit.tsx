import { MIN_PAYERS, MIN_SALES } from "../orbit/money"
import { usdc, useOrbit } from "../orbit/store"

export default function Credit() {
	const orbit = useOrbit()
	return (
		<section className="panel">
			<h2>Credit ladder</h2>
			<p>
				{orbit.desk.sales.length} sales · {orbit.desk.payers.length} payers · {orbit.desk.completed} advances
				closed
			</p>
			<p className="mono">Volume {usdc(orbit.totalReceived)} USDC · max advance {usdc(orbit.cap)} USDC</p>
			<p>
				Gates: at least {MIN_SALES} sales and {MIN_PAYERS} payers, then the smaller of the rung (10 / 25 / 50 /
				100) and 30% of volume.
			</p>
		</section>
	)
}
