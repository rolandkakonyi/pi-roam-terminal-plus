import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { ForwardsOn, PortsKind } from "@earendil-works/pi-roam/v1/ports";
import { PageConnection, useHeld, useMe, useRegistry, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useState } from "react";
import { forwardAddress, loopbackPort } from "./forwarding.ts";
import { openExternal } from "./links.ts";
import "./forwards.css";

type Props = { session: SessionId; url: string; close: () => void };

export function ForwardPicker(props: Props) {
	const me = useMe();
	const connection = useRegistry(PageConnection);
	const port = loopbackPort(props.url);
	if (!port) return <span>Only loopback web addresses can use a forward.</span>;
	if (connection && connection !== "connected") return <span>Reconnect to check forwards.</span>;
	if (me?.kind !== "person" || !me.owner) return <span>Only the signed-in owner can open private forward links.</span>;
	return <MachinePicker key={`${props.session}:${props.url}`} {...props} port={port} />;
}

function MachinePicker({ session, url, close, port }: Props & { port: number }) {
	const [selected, select] = useState("");
	const machines = useMachines(session);
	const listed = useThings(session, { kind: PortsKind });
	const row = listed.kind === "ready" ? listed.rows.findLast((item) => !item.hidden) : undefined;
	const forwards = row && idOf(PortsKind, row);
	const rows = machines.kind === "ready" ? machines.rows.filter((item) => item.access !== "none") : [];
	const machine = rows.find((item) => item.machine === selected && item.status === "ready")?.machine;
	// Never enumerate all machines' forwards to try to infer the terminal's location.
	const hold = useHeld(ForwardsOn, machine && forwards ? { workspace: session, forwards, machine } : undefined, [
		"status",
		"forwards",
	]);
	if (listed.kind === "loading" || machines.kind === "loading") return <span>Loading machines…</span>;
	if (!forwards || !rows.length) return <span>Port forwards or machines are unavailable here.</span>;

	const data = hold.kind === "ready" ? hold.held.data : undefined;
	const match = data?.forwards.rows.find((item) => item.port === port);
	const address = match && forwardAddress(url, match);
	function preview() {
		if (!machine) return selected ? "Machine unavailable. Choose another." : "Choose the machine running the server.";
		if (hold.kind === "loading") return "Checking forwards…";
		if (data?.status.kind === "none") return "This machine does not support forwarding.";
		if (data?.status.kind !== "ready") return "Forwards are unavailable on this machine.";
		if (!match) return `No forward for port ${port}. Check Global Settings → Agent tools → Port forwards.`;
		if (!address) return "This forward has no usable owner address.";
		return (
			<>
				{match.name && <bdi>{match.name}</bdi>}
				{match.public && <span>This port is also public.</span>}
				<code dir="ltr">{address}</code>
				<button
					key={address}
					type="button"
					onClick={(event) => {
						if (!event.isTrusted) return;
						openExternal(address);
						close();
					}}
				>
					Open owner link in new tab
				</button>
			</>
		);
	}
	return (
		<div className="terminal-plus-forward">
			<label>
				Machine for port {port}
				<select value={machine ?? ""} onChange={(event) => select(event.target.value)}>
					<option value="">Select machine…</option>
					{rows.map((item) => (
						<option key={item.machine} value={item.machine} disabled={item.status !== "ready"}>
							{item.name}
							{rows.some((other) => other !== item && other.name === item.name) && ` (${item.machine})`}
							{item.status !== "ready" && " (offline)"}
						</option>
					))}
				</select>
			</label>
			<div aria-live="polite">{preview()}</div>
		</div>
	);
}
