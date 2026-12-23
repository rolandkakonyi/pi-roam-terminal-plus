// Pi Roam 1.10: Screen draws divs containing spans, one ASCII run or one boxed glyph
// per span. A soft wrap belongs to the row that continues, not its successor.
export function urlAt(line: string, offset: number) {
	for (const match of line.matchAll(/\bhttps?:\/\/[^\s<>"'`]+/gi)) {
		if (match.index > offset) break;
		if (offset >= match.index + match[0].length) continue;
		let raw = match[0].replace(/[.,;:!?]+$/, "");
		for (const [left, right] of [
			["(", ")"],
			["[", "]"],
			["{", "}"],
		]) {
			if (raw.endsWith(right) && raw.split(right).length > raw.split(left).length) raw = raw.slice(0, -1);
		}
		if (offset >= match.index + raw.length || /[\\\u202a-\u202e\u2066-\u2069]/u.test(raw)) return;
		const url = URL.parse(raw);
		if (url && !url.username && !url.password && (url.protocol === "https:" || url.protocol === "http:")) {
			// The browser may add a slash or escape characters. Underline the original text.
			return { url: url.href, start: match.index, end: match.index + raw.length };
		}
	}
}

function hit(event: Pick<MouseEvent, "target" | "clientX">) {
	const span = event.target;
	if (
		!(span instanceof HTMLSpanElement) ||
		!span.matches("[data-terminal] [data-terminal-screen] > div:first-child > div > span")
	)
		return;
	const row = span.parentElement!;
	const rect = span.getBoundingClientRect();
	if (!rect.width || event.clientX < rect.left || event.clientX >= rect.right) return;
	// Use the rendered width, including any scaling. Boxed glyphs can take two cells.
	let offset = span.style.width ? 0 : Math.floor(((event.clientX - rect.left) / rect.width) * span.textContent.length);
	for (let s = span.previousElementSibling; s; s = s.previousElementSibling) offset += s.textContent.length;
	let first = row;
	while (first.previousElementSibling?.hasAttribute("data-wrapped")) {
		first = first.previousElementSibling as HTMLElement;
		offset += first.textContent.length;
		if (offset > 16384) return;
	}
	let line = first.textContent;
	let end: Element = first;
	while (end.hasAttribute("data-wrapped")) {
		// Never open a truncated URL extending below the viewport.
		if (!end.nextElementSibling || line.length > 16384) return;
		end = end.nextElementSibling;
		line += end.textContent;
	}
	const link = urlAt(line, offset);
	if (link) return { ...link, span, first };
}

type Link = NonNullable<ReturnType<typeof hit>>;
const highlightName = "terminal-plus-url";

// One range can cross ANSI style spans and soft wraps. Never split the terminal's
// own text nodes: it uses them for selection, copy and pointer coordinates.
function underline({ first, start, end }: Link) {
	const walker = document.createTreeWalker(first.parentElement!, NodeFilter.SHOW_TEXT);
	walker.currentNode = first;
	let startContainer: Node | undefined;
	let startOffset = 0;
	let offset = 0;
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const next = offset + node.textContent!.length;
		if (!startContainer && start < next) {
			startContainer = node;
			startOffset = start - offset;
		}
		if (startContainer && end <= next) {
			const range = new StaticRange({ startContainer, startOffset, endContainer: node, endOffset: end - offset });
			CSS.highlights.set(highlightName, new Highlight(range));
			return;
		}
		offset = next;
	}
}

export function listen() {
	const controller = new AbortController();
	const capture = { capture: true, signal: controller.signal };
	const apple = /Mac|iPhone|iPad/.test(navigator.platform);
	const modified = (e: MouseEvent | KeyboardEvent) =>
		!e.shiftKey && !e.altKey && (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
	let pointer: { x: number; y: number } | undefined;
	let hover: Link | undefined;
	function point(link?: Link) {
		if (hover?.span === link?.span && hover?.start === link?.start && hover?.url === link?.url) return;
		hover?.span.removeAttribute("data-terminal-plus-url");
		hover = link;
		CSS.highlights?.delete(highlightName);
		if (!link) return;
		link.span.setAttribute("data-terminal-plus-url", "");
		if (CSS.highlights) underline(link);
	}
	// A modifier may change while the mouse is stationary, after a terminal redraw.
	function keys(e: KeyboardEvent) {
		if (e.repeat || !pointer || !["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
		const { x, y } = pointer;
		point(modified(e) ? hit({ target: document.elementFromPoint(x, y), clientX: x }) : undefined);
	}
	let press: { id: number; x: number; y: number; url: string; dragged: boolean } | undefined;
	function reset() {
		pointer = undefined;
		point();
		press = undefined;
	}
	function consume(e: Event) {
		e.preventDefault();
		e.stopPropagation();
	}
	window.addEventListener(
		"pointermove",
		(e) => {
			if (press && e.pointerId === press.id && e.buttons === 1) {
				if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press.dragged = true;
				consume(e);
				return;
			}
			pointer = e.pointerType === "mouse" && !e.buttons ? { x: e.clientX, y: e.clientY } : undefined;
			point(pointer && modified(e) ? hit(e) : undefined);
		},
		capture,
	);
	// Claim only a link gesture, before PointerInput can forward a press to a TUI.
	window.addEventListener(
		"pointerdown",
		(e) => {
			press = undefined;
			if (e.pointerType !== "mouse" || e.button !== 0 || !modified(e)) return;
			const link = hit(e);
			if (!link) return;
			press = { id: e.pointerId, x: e.clientX, y: e.clientY, url: link.url, dragged: false };
			consume(e);
		},
		capture,
	);
	window.addEventListener(
		"pointerup",
		(e) => {
			if (!press || press.id !== e.pointerId) return;
			consume(e);
			if (e.button !== 0 || !modified(e) || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4)
				press.dragged = true;
		},
		capture,
	);
	window.addEventListener(
		"click",
		(e) => {
			const start = press;
			press = undefined;
			if (!start || !e.isTrusted || e.button !== 0 || !e.detail) return;
			consume(e);
			if (!start.dragged && modified(e) && hit(e)?.url === start.url) {
				// Pi Roam for Mac forwards link activations to the browser, not window.open() requests.
				const anchor = document.createElement("a");
				anchor.href = start.url;
				anchor.target = "_blank";
				anchor.rel = "noopener noreferrer";
				anchor.click();
			}
		},
		capture,
	);
	window.addEventListener("keydown", keys, capture);
	window.addEventListener("keyup", keys, capture);
	window.addEventListener("pointerout", (e) => {
		if (!e.relatedTarget) reset();
	}, capture);
	window.addEventListener("pointercancel", reset, capture);
	window.addEventListener("blur", reset, { signal: controller.signal });
	return () => {
		controller.abort();
		reset();
	};
}
