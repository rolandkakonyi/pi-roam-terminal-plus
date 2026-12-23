// Pi Roam 1.10: Screen draws divs containing spans, one ASCII run or one boxed glyph
// per span. A soft wrap belongs to the row that continues, not its successor.
export function urlAt(line: string, offset: number): string | undefined {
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
			return url.href;
		}
	}
}

function hit(event: MouseEvent) {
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
	const url = urlAt(line, offset);
	if (url) return { url, span };
}

export function listen() {
	const controller = new AbortController();
	const capture = { capture: true, signal: controller.signal };
	const apple = /Mac|iPhone|iPad/.test(navigator.platform);
	const modified = (e: MouseEvent) =>
		!e.shiftKey && !e.altKey && (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
	let hover: HTMLElement | undefined;
	function point(span?: HTMLElement) {
		if (hover === span) return;
		hover?.removeAttribute("data-terminal-plus-url");
		hover = span;
		hover?.setAttribute("data-terminal-plus-url", "");
	}
	let press: { id: number; x: number; y: number; url: string; dragged: boolean } | undefined;
	function reset() {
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
			point(e.pointerType === "mouse" && !e.buttons && modified(e) ? hit(e)?.span : undefined);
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
				window.open(start.url, "_blank", "noopener,noreferrer");
			}
		},
		capture,
	);
	window.addEventListener("keyup", () => point(), capture);
	window.addEventListener("pointercancel", reset, capture);
	window.addEventListener("blur", reset, { signal: controller.signal });
	return () => {
		controller.abort();
		reset();
	};
}
