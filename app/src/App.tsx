import { NavLink, Outlet, Route, Routes } from "react-router-dom"
import "./orbit/orbit.css"
import Advance from "./pages/Advance"
import Attack from "./pages/Attack"
import Credit from "./pages/Credit"
import Debug from "./pages/Debug"
import Desk from "./pages/Desk"
import Extract from "./pages/Extract"
import Landing from "./pages/Landing"

function App() {
	return (
		<Routes>
			<Route path="/" element={<Landing />} />
			<Route element={<Shell />}>
				<Route path="/desk" element={<Desk />} />
				<Route path="/credit" element={<Credit />} />
				<Route path="/advance" element={<Advance />} />
				<Route path="/extract" element={<Extract />} />
				<Route path="/attack" element={<Attack />} />
				<Route path="/debug" element={<Debug />} />
				<Route path="/debug/:contractName" element={<Debug />} />
			</Route>
		</Routes>
	)
}

const Shell = () => (
	<div className="shell">
		<header>
			<strong>Òjà Orbit</strong>
			<nav>
				<NavLink to="/" end>
					Market
				</NavLink>
				<NavLink to="/desk">Desk</NavLink>
				<NavLink to="/credit">Credit</NavLink>
				<NavLink to="/advance">Advance</NavLink>
				<NavLink to="/extract">Extract</NavLink>
				<NavLink to="/attack">Attack</NavLink>
			</nav>
		</header>
		<main>
			<Outlet />
		</main>
	</div>
)

export default App
