import { MIN_PAYERS, MIN_SALES } from "../sash/money"
import { usdc, useSash } from "../sash/store"

const proof: [string, string][] = [
	["Five sales", "73c21d71f0ec2eacce4b16a36a920dc731979989849ec719dfb98856d2ec88c3"],
	["Request 10 SASH", "549b511a08fa17ab67dbe3298eaf38c13a686aad8812bf631c10d0ef0b5898dd"],
	["Lender funds", "1535d4bccb2856b070eab4ee2238b03a8edead6ab297cf73a7713d3ec2024748"],
	["Next sale repays 20%", "350910e035006d010f66f1cb41678a0395fd3712397e2a8ba7ccfa3ecffc1847"],
]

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
			<h2>Testnet proof</h2>
			<p>
				These transactions are on the deployed contract. The interactive numbers above are the browser ledger.
				The settlement asset is SASH, a test stable the demo account issues, because Circle testnet USDC is
				captcha-gated and the seller balance was zero.
			</p>
			<ul>
				{proof.map(([label, hash]) => (
					<li key={hash}>
						<a href={`https://stellar.expert/explorer/testnet/tx/${hash}`}>{label}</a>
					</li>
				))}
			</ul>
		</section>
	)
}
