import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { type Route, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { SessionPart, SessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useMemo, useRef } from "react";
import { webUrl } from "./targets.ts";

// Browser's side entry accepts a conversation, not a URL. Never put the URL in the Roam route.
const browser = plugin("rolandkakonyi.browser").sidePart<ConversationKey | undefined>("pane");
const pane = `side:${browser.part}`;

export function browserFocused(route: Route, session: SessionId, conversation: ConversationKey) {
	return (
		route.kind === "target" &&
		route.face.kind === "app" &&
		route.target.kind === "workspace" &&
		route.target.workspace === session &&
		route.piece.length === 3 &&
		route.piece[0] === "~side" &&
		route.piece[1] === browser.part &&
		route.piece[2] === conversation
	);
}

function sessionFrame(session: SessionId) {
	const frames = document.querySelectorAll(`[data-coding-session="${CSS.escape(session)}"]`);
	return frames.length === 1 ? frames[0] : undefined;
}

// Pi Roam 1.10/1.11 + Browser 0.1: only the focused Browser view's own Address and Go pair.
function addressBar(frame: Element) {
	const inputs = frame.querySelectorAll<HTMLInputElement>(
		`:scope > [data-coding-area="${pane}"] [data-coding-view="${pane}"] form > input[aria-label="Address"][inputmode="url"]`,
	);
	if (inputs.length !== 1) return;
	const input = inputs[0];
	const form = input.form;
	const go = input.nextElementSibling;
	if (
		!form ||
		form !== input.parentElement ||
		form.hasAttribute("action") ||
		!(go instanceof HTMLButtonElement) ||
		go.type !== "submit" ||
		go.form !== form ||
		go.textContent !== "Go" ||
		input.closest("[data-coding-session]") !== frame ||
		input.disabled ||
		input.readOnly ||
		input.closest("[inert]") ||
		!input.getClientRects().length
	)
		return;
	return { input, go, form };
}

export function useBrowserAction(
	session: SessionId,
	conversation: ConversationKey,
	side: SessionSide | undefined,
	parts: readonly SessionPart[] | undefined,
) {
	const route = useRoute();
	const enabled = parts?.some((part) => part.slot === "side" && part.part === browser.part && part.tabs === "one");
	const focused = useRef(false);
	const pending = useRef<AbortController | undefined>(undefined);
	useLayoutEffect(() => {
		focused.current = browserFocused(route, session, conversation);
		if (!focused.current) pending.current?.abort();
	}, [route, session, conversation]);
	useLayoutEffect(() => () => pending.current?.abort(), [session, conversation, side, enabled]);

	return useMemo(() => {
		if (!enabled || !side) return;
		return (raw: string) => {
			pending.current?.abort();
			const url = webUrl(raw);
			if (!url) return;
			const frame = sessionFrame(session);
			if (!frame) return;
			side.open(browser, conversation);

			// The pane may be kept mounted on another conversation, or still starting Chromium.
			// Wait for the route AND the rendered controls. Any subsequent interaction wins.
			const controller = new AbortController();
			pending.current = controller;
			const { signal } = controller;
			const stop = () => controller.abort();
			for (const event of ["pointerdown", "keydown", "popstate", "pagehide"]) {
				window.addEventListener(event, stop, { capture: true, signal });
			}
			const timeout = window.setTimeout(stop, 5000);
			const check = window.setInterval(() => {
				if (document.hidden || sessionFrame(session) !== frame) return stop();
				if (!focused.current) return;
				const bar = addressBar(frame);
				if (!bar) return;
				stop();
				const { input, go, form } = bar;
				if (!go.disabled || input.value === url) return; // Preserve a draft or an already open page.
				// Use the browser's setter so React observes the edit. Dispatch the pane's handler only,
				// never a native submission or navigation if the plugin has changed.
				Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, url);
				input.dispatchEvent(new Event("input", { bubbles: true }));
				if (!go.disabled && input.value === url && input.isConnected && addressBar(frame)?.input === input) {
					form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
				}
			}, 75);
			signal.addEventListener("abort", () => {
				clearInterval(check);
				clearTimeout(timeout);
			});
		};
	}, [session, conversation, side, enabled]);
}
