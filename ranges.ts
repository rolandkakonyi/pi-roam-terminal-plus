// Range offsets are in the terminal's displayed text, across sibling style
// spans and soft-wrapped rows. Don't split text nodes or alter the selection.
export function textRange(first: Element, start: number, end: number) {
	const walker = document.createTreeWalker(first.parentElement!, NodeFilter.SHOW_TEXT);
	walker.currentNode = first;
	let offset = 0;
	let range: Range | undefined;
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const next = offset + node.textContent!.length;
		if (!range && start < next) {
			range = document.createRange();
			range.setStart(node, start - offset);
		}
		if (range && end <= next) {
			range.setEnd(node, end - offset);
			return range;
		}
		offset = next;
	}
}

// Files.open supports a line but no column. Once that exact line is marked in
// the text viewer, scroll the requested character into view and flash it.
export function revealColumn(frame: Element, path: string, line: number, column: number) {
	const name = "terminal-plus-column";
	const until = performance.now() + 4000;
	let handle: number;
	let timer: number;
	let mark: Highlight | undefined;
	function stop() {
		cancelAnimationFrame(handle);
		clearTimeout(timer);
		if (mark && CSS.highlights.get(name) === mark) CSS.highlights.delete(name);
	}
	function find() {
		if (!frame.isConnected || performance.now() > until) return;
		const suffix = path.replaceAll("\\", "/").replace(/^\.\//, "");
		for (const el of frame.querySelectorAll(`[data-files-text] [data-files-line-mark="${line}"]`)) {
			const actual = el.closest<HTMLElement>("[data-files-file]")?.dataset.filesFile?.replaceAll("\\", "/");
			const pre = el.closest<HTMLElement>("[data-files-text]");
			if (!pre?.offsetWidth || !(actual === suffix || actual?.endsWith(`/${suffix}`))) continue;
			const text = pre.textContent;
			let begin = 0;
			for (let i = 1; i < line; i++) {
				begin = text.indexOf("\n", begin) + 1;
				if (!begin) return;
			}
			const newline = text.indexOf("\n", begin);
			const end = newline === -1 ? text.length : newline;
			if (end === begin) return;
			const at = Math.min(begin + column - 1, end - 1);
			const range = textRange(pre, at, at + 1);
			if (!range) return;
			const box = range.getBoundingClientRect();
			for (let p: HTMLElement | null = pre; p && p !== frame; p = p.parentElement) {
				if (p.scrollWidth <= p.clientWidth) continue;
				const view = p.getBoundingClientRect();
				if (box.left < view.left || box.right > view.right) p.scrollLeft += box.left - view.left - view.width / 2;
				break;
			}
			if (CSS.highlights) {
				mark = new Highlight(range);
				CSS.highlights.set(name, mark);
				timer = window.setTimeout(stop, 3500);
			}
			return;
		}
		handle = requestAnimationFrame(find);
	}
	handle = requestAnimationFrame(find);
	return stop;
}
