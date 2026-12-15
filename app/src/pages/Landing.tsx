import { Link } from "react-router-dom"

export default function Landing() {
	return (
		<section className="landing">
			<nav>
				<Link to="/desk">Desk</Link>
				<Link to="/credit">Credit</Link>
				<Link to="/advance">Advance</Link>
				<Link to="/extract">Extract</Link>
				<Link to="/attack">Attack</Link>
			</nav>
			<h1>
				Òjà
				<br />
				Orbit
			</h1>
			<p>Sale-backed credit for merchants. Think in naira. Settle USDC. The next sale pays the advance back.</p>
			<Link className="cta" to="/desk">
				Open merchant desk
			</Link>
		</section>
	)
}
