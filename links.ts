import { textRange } from "./ranges.ts";
import { destination, type Match, targetAt, webUrl } from "./targets.ts";

export { urlAt } from "./targets.ts";

export type Link = Match & { span: HTMLSpanElement; first: Element; text: string };
export type Place = { x: number; y: number };
export type Navigation = {
	repo?: string;
	file?: (link: Link) => void;
	menu: (link: Link, at: Place) => void;
};

// A coding frame may be embedded alongside other sessions on the same page.
// Never fall back to another frame's Files, Browser, or repository setting.
export const navigation = new WeakMap<Element, Navigation>();
function actions(span: Element) {
	const frame = span.closest("[data-coding-session]");
	return frame ? navigation.get(frame) : undefined;
}

// Stock Pi 1.10/1.11 doesn't export OSC 8 destinations. A cooperating renderer
// can supply this row-local range synchronously (see docs/osc8). Never trust
// the printed label, or reinterpret a refused destination as a visible URL.
function hyperlink(span: HTMLSpanElement, offset: number) {
	const detail: { offset: number; link?: { uri: string; start: number; end: number } } = { offset };
	span.dispatchEvent(new CustomEvent("pi-terminal-hyperlink", { bubbles: true, detail }));
	return detail.link;
}

function hit(event: Pick<MouseEvent, "target" | "clientX">): Link | undefined {
	const span = event.target;
	if (
		!(span instanceof HTMLSpanElement) ||
		!span.matches("[data-terminal] [data-terminal-screen] > div:first-child > div > span")
	)
		return;
	const row = span.parentElement!;
	const rect = span.getBoundingClientRect();
	if (!rect.width || event.clientX < rect.left || event.clientX >= rect.right) return;
	// Use the rendered width including scaling. Boxed glyphs can take two cells.
	let offset = span.style.width ? 0 : Math.floor(((event.clientX - rect.left) / rect.width) * span.textContent.length);
	const osc = hyperlink(span, offset);
	for (let s = span.previousElementSibling; s; s = s.previousElementSibling) offset += s.textContent.length;
	if (osc) {
		const { start, end, uri } = osc;
		const url = webUrl(uri);
		if (!url || !actions(span) || !(0 <= start && start <= offset && offset < end && end <= row.textContent.length))
			return;
		return {
			span,
			first: row,
			start,
			end,
			target: { kind: "web", url, hidden: true },
			text: row.textContent.slice(start, end),
		};
	}
	let first = row;
	while (first.previousElementSibling?.hasAttribute("data-wrapped")) {
		first = first.previousElementSibling as HTMLElement;
		offset += first.textContent.length;
		if (offset > 16384) return;
	}
	let line = first.textContent;
	let end: Element = first;
	while (end.hasAttribute("data-wrapped")) {
		if (!end.nextElementSibling || line.length > 16384) return;
		end = end.nextElementSibling;
		line += end.textContent;
	}
	const match = targetAt(line, offset);
	if (!match) return;
	const nav = actions(span);
	if (match.target.kind === "file" && !nav?.file) return;
	if (match.target.kind === "github" && !match.target.repo && !nav) return;
	return { ...match, span, first, text: line.slice(match.start, match.end) };
}

export function describe(link: Link, repo?: string) {
	const target = link.target;
	if (target.kind === "file") return `Open in session files · ${link.text}`;
	return destination(target, repo) ?? `Choose a GitHub repository for ${link.text}`;
}

function sameLink(before: Link, now: Link) {
	return (
		before.span === now.span &&
		before.start === now.start &&
		before.text === now.text &&
		before.target.kind === now.target.kind &&
		destination(before.target) === destination(now.target) &&
		(before.target.kind !== "web" || (now.target.kind === "web" && before.target.hidden === now.target.hidden))
	);
}

function activate(link: Link, at: Place) {
	const nav = actions(link.span);
	if (link.target.kind === "file") return nav?.file?.(link);
	const url = destination(link.target, nav?.repo);
	if (!url || (link.target.kind === "web" && link.target.hidden)) return nav?.menu(link, at);
	openExternal(url);
}

// Pi Roam for Mac forwards link activations to the browser, not window.open() requests.
export function openExternal(address: string) {
	const url = webUrl(address);
	if (!url) return;
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.target = "_blank";
	anchor.rel = "noopener noreferrer";
	anchor.click();
}

const highlightName = "terminal-plus-url";
function preview(link: Link, at: Place) {
	const tip = document.createElement("div");
	tip.dataset.terminalPlusPreview = "";
	tip.role = "tooltip";
	tip.textContent = describe(link, actions(link.span)?.repo);
	document.body.append(tip);
	tip.style.left = `${Math.max(6, Math.min(at.x, innerWidth - tip.offsetWidth - 8))}px`;
	tip.style.top = `${at.y > tip.offsetHeight + 24 ? at.y - tip.offsetHeight - 22 : at.y + 24}px`;
	return tip;
}

export function listen() {
	const controller = new AbortController();
	const capture = { capture: true, signal: controller.signal };
	const apple = /Mac|iPhone|iPad/.test(navigator.platform);
	const modified = (e: MouseEvent | KeyboardEvent) =>
		!e.shiftKey && !e.altKey && (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
	let pointer: Place | undefined;
	let hover: Link | undefined;
	let tip: HTMLElement | undefined;
	const repaint = new MutationObserver(() => point());
	function point(link?: Link) {
		if ((!hover && !link) || (hover && link && sameLink(hover, link))) return;
		repaint.disconnect();
		hover?.span.removeAttribute("data-terminal-plus-url");
		tip?.remove();
		hover = link;
		CSS.highlights?.delete(highlightName);
		if (!link || !pointer) return;
		link.span.setAttribute("data-terminal-plus-url", "");
		tip = preview(link, pointer);
		const range = textRange(link.first, link.start, link.end);
		if (!range) return;
		if (CSS.highlights) CSS.highlights.set(highlightName, new Highlight(range));
		// Only observe rows occupied by the hovered link, not the output stream.
		for (let row: Element | null = link.first; row; row = row.nextElementSibling) {
			repaint.observe(row, { childList: true, attributeFilter: ["data-wrapped"] });
			if (row.contains(range.endContainer)) break;
		}
	}
	function keys(e: KeyboardEvent) {
		if (e.key === "Escape") return point();
		if (e.repeat || !pointer || !["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
		const { x, y } = pointer;
		point(modified(e) ? hit({ target: document.elementFromPoint(x, y), clientX: x }) : undefined);
	}
	let press: { id: number; at: Place; link: Link; dragged: boolean } | undefined;
	function reset() {
		pointer = undefined;
		point();
		press = undefined;
	}
	function consume(e: Event) {
		e.preventDefault();
		e.stopPropagation();
	}
	const place = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY });
	const moved = (at: Place, e: MouseEvent) => Math.hypot(e.clientX - at.x, e.clientY - at.y) > 4;
	window.addEventListener(
		"pointermove",
		(e) => {
			if (press && e.pointerId === press.id && e.buttons) {
				if (moved(press.at, e)) {
					press.dragged = true;
					point();
				}
				consume(e);
				return;
			}
			pointer = e.pointerType === "mouse" && !e.buttons ? place(e) : undefined;
			point(pointer && modified(e) ? hit(e) : undefined);
		},
		capture,
	);
	// Claim only a link gesture, before the terminal forwards a press to a TUI.
	window.addEventListener(
		"pointerdown",
		(e) => {
			press = undefined;
			if (e.pointerType !== "mouse" || e.button !== 0 || !modified(e)) return;
			const link = hit(e);
			if (!link) return;
			press = { id: e.pointerId, at: place(e), link, dragged: false };
			consume(e);
		},
		capture,
	);
	window.addEventListener(
		"pointerup",
		(e) => {
			if (!press || press.id !== e.pointerId) return;
			consume(e);
			if (e.button !== 0 || !modified(e) || moved(press.at, e)) press.dragged = true;
		},
		capture,
	);
	// Bubble *after* PointerInput: a TUI that owns the mouse already prevented
	// the native menu. Don't take its right button or a touch long-press.
	window.addEventListener(
		"contextmenu",
		(e) => {
			if (!e.isTrusted || e.defaultPrevented || e.shiftKey || ("pointerType" in e && e.pointerType !== "mouse")) return;
			if (window.getSelection()?.isCollapsed === false) return;
			const link = hit(e);
			const nav = link && actions(link.span);
			if (!link || !nav) return;
			consume(e);
			point();
			nav.menu(link, place(e));
		},
		{ signal: controller.signal },
	);
	window.addEventListener(
		"click",
		(e) => {
			const start = press;
			press = undefined;
			if (!start || !e.isTrusted || e.button !== 0 || !e.detail) return;
			consume(e);
			const link = hit(e);
			if (!start.dragged && modified(e) && link && sameLink(start.link, link)) {
				point();
				activate(link, place(e));
			}
		},
		capture,
	);
	window.addEventListener("keydown", keys, capture);
	window.addEventListener("keyup", keys, capture);
	window.addEventListener(
		"pointerout",
		(e) => {
			if (!e.relatedTarget) reset();
		},
		capture,
	);
	window.addEventListener("wheel", () => point(), capture);
	window.addEventListener("pointercancel", reset, capture);
	window.addEventListener("blur", reset, { signal: controller.signal });
	return () => {
		controller.abort();
		reset();
	};
}
