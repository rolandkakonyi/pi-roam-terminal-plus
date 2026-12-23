import type { Forward } from "@earendil-works/pi-roam/v1/ports";
import { webUrl } from "./targets.ts";

function webAddress(text: string) {
	const address = webUrl(text);
	if (address) return new URL(address);
}

function portOf(url: URL) {
	const host = url.hostname;
	if (host !== "localhost" && host !== "localhost." && host !== "[::1]" && !/^127(?:\.\d+){3}$/.test(host)) return;
	if (url.port) return Number(url.port) || undefined;
	return url.protocol === "https:" ? 443 : 80;
}

export function loopbackPort(text: string) {
	const url = webAddress(text);
	return url && portOf(url);
}

/** Only an existing owner's address at the exact port. Never resolve a //path as a new authority. */
export function forwardAddress(text: string, forward: Pick<Forward, "port" | "url">) {
	const source = webAddress(text);
	if (!source || portOf(source) !== forward.port || !forward.url) return;
	const target = webAddress(forward.url);
	// No contract for joining carrier-specific paths or merging credentials in query strings.
	if (!target || target.href !== `${target.origin}/`) return;
	if (source.protocol === "https:" && target.protocol !== "https:") return;
	return target.origin + source.href.slice(source.origin.length);
}
