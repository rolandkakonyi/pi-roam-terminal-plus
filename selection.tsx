import { Composer } from "@earendil-works/elanor-react";
import { type ComposerButtonProps, useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useRef } from "react";
import { draftOutput, joinRows, markdown } from "./selection-text.ts";
import "./selection.css";

// Register on the mounted composer, not the last focused session. A pane can
// move between splits and a subagent may have its own composer beside chat.
type Draft = { session: string; append: (value: string) => boolean };
const drafts = new WeakMap<Element, Draft>();

export function SelectionBridge({ where: { session, conversation } }: ComposerButtonProps) {
	const marker = useRef<HTMLSpanElement>(null);
	const actions = Composer.useActions();
	const open = useOpenConversation();
	useLayoutEffect(() => {
		const element = marker.current;
		if (!element || !session || conversation === undefined) return;
		drafts.set(element, {
			session,
			append(value) {
				if (!actions.insert(value, { at: "end", startLine: true })) return false;
				open?.(conversation);
				actions.focus({ at: "end" });
				return true;
			},
		});
		return () => {
			drafts.delete(element);
		};
	}, [actions, session, conversation, open]);
	return <span hidden ref={marker} data-terminal-plus-draft="" />;
}

function chatOf(frame: Element | null) {
	if (!frame) return;
	for (const marker of frame.querySelectorAll("[data-terminal-plus-draft]")) {
		if (marker.closest("[data-coding-session]") !== frame || marker.closest("[data-pane-kept]")) continue;
		const pane = marker.closest("[data-pane], [data-coding-strip-body]");
		if (!pane?.matches('[data-pane="transcript"], [data-coding-strip-body="transcript"]')) continue;
		const draft = drafts.get(marker);
		if (draft && draft.session === frame.getAttribute("data-coding-session")) return draft;
	}
}

function selectedOutput() {
	const selection = document.getSelection();
	if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return;
	const range = selection.getRangeAt(0);
	// The common ancestor must itself be inside one screen's rows. This excludes
	// selections starting in chat, crossing terminals or ending in the footer.
	const ancestor = range.commonAncestorContainer;
	const rows = (ancestor instanceof Element ? ancestor : ancestor.parentElement)?.closest(
		"[data-terminals-pane] [data-terminal] [data-terminal-screen] > div:first-child",
	);
	if (!rows || rows.closest("[inert], [data-pane-kept]") || !rows.getClientRects().length) return;
	const selected = [...rows.children].filter((row) => range.intersectsNode(row));
	const text = joinRows(
		selected.map((row) => {
			const slice = document.createRange();
			slice.selectNodeContents(row);
			if (row.contains(range.startContainer)) slice.setStart(range.startContainer, range.startOffset);
			if (row.contains(range.endContainer)) slice.setEnd(range.endContainer, range.endOffset);
			return { text: slice.toString(), wrapped: row.hasAttribute("data-wrapped") };
		}),
	);
	if (!text.trim()) return;
	return { text, rows, range, draft: chatOf(rows.closest("[data-coding-session]")) };
}

const choices = [
	["copy", "Copy"],
	["markdown", "Copy as Markdown"],
	["attach", "Attach output"],
	["ask", "Ask Pi"],
	["command", "Explain command"],
	["error", "Explain error"],
	["fix", "Fix this"],
] as const;

function position(bar: HTMLElement, rect: DOMRect) {
	const gap = 8;
	const x = rect.left + (rect.width - bar.offsetWidth) / 2;
	const above = rect.top - bar.offsetHeight - gap;
	const below = Math.min(rect.bottom + gap, innerHeight - bar.offsetHeight - gap);
	bar.style.left = `${Math.max(gap, Math.min(x, innerWidth - bar.offsetWidth - gap))}px`;
	bar.style.top = `${Math.max(gap, above >= gap ? above : below)}px`;
}

export function installSelection() {
	const controller = new AbortController();
	const { signal } = controller;
	const capture = { capture: true, signal };
	let bar: HTMLElement | undefined;
	let anchor: Element | undefined;
	let dragging = false;
	function close() {
		bar?.remove();
		bar = undefined;
		anchor = undefined;
	}
	function show() {
		close();
		if (dragging) return;
		const output = selectedOutput();
		if (!output) return;
		const toolbar = document.createElement("div");
		bar = toolbar;
		anchor = output.rows;
		toolbar.dataset.terminalPlusSelection = "";
		toolbar.popover = "manual";
		toolbar.setAttribute("role", "group");
		toolbar.setAttribute("aria-label", "Terminal selection");
		toolbar.onmousedown = (e) => e.preventDefault(); // Keep the terminal selection.
		for (const [action, label] of choices) {
			const button = document.createElement("button");
			button.type = "button";
			button.setAttribute("aria-label", label);
			button.textContent = label;
			button.dataset.terminalPlusAction = action;
			if (action !== "copy" && action !== "markdown") {
				if (!output.draft) continue;
				button.title = `${label} — add to chat draft for review`;
			}
			button.onclick = async (e) => {
				if (!e.isTrusted || bar !== toolbar) return;
				// Check again after redraws, tab switches or a change of write access.
				const now = selectedOutput();
				if (!now || now.rows !== output.rows || now.text !== output.text) return close();
				if (action === "copy" || action === "markdown") {
					try {
						await navigator.clipboard.writeText(action === "copy" ? now.text : markdown(now.text));
						button.textContent = "Copied";
					} catch {
						button.textContent = "Copy failed";
					}
					window.setTimeout(() => {
						button.textContent = label;
					}, 1200);
					return;
				}
				if (!now.draft || now.draft !== output.draft) return close();
				if (now.draft.append(draftOutput(action, now.text))) close();
				else button.textContent = "Draft unavailable";
			};
			toolbar.append(button);
		}
		document.body.append(toolbar);
		toolbar.showPopover?.();
		position(toolbar, output.range.getBoundingClientRect());
	}
	window.addEventListener(
		"pointerdown",
		(e) => {
			if (bar?.contains(e.target as Node)) return;
			close();
			dragging = e.button === 0 && e.target instanceof Element && !!e.target.closest("[data-terminal-screen]");
		},
		capture,
	);
	function finish() {
		if (!dragging) return;
		dragging = false;
		show();
	}
	window.addEventListener("pointerup", finish, capture);
	window.addEventListener("pointercancel", finish, capture);
	document.addEventListener("selectionchange", show, { signal });
	window.addEventListener(
		"keydown",
		(e) => {
			if (e.key === "Escape") close();
		},
		capture,
	);
	window.addEventListener("resize", close, capture);
	window.addEventListener(
		"scroll",
		(e) => {
			// An unrelated transcript may be scrolling as an answer streams.
			if (anchor && e.target instanceof Node && e.target.contains(anchor)) close();
		},
		capture,
	);
	window.addEventListener(
		"blur",
		() => {
			dragging = false;
			close();
		},
		{ signal },
	);
	return () => {
		controller.abort();
		close();
	};
}
