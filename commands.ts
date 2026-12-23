// Pi 1.10–1.11: there is no public paste-with-text API. Leave AnswerFoot to other plugins;
// offer an action only for a selection inside one finished answer's Elanor code block.
const block =
	'[data-transcript] [data-transcript-answer="final"] [data-transcript-markdown] [data-code-snippet] pre > code';
const session = "[data-coding-session]";
const hidden = "[data-pane-kept], [data-coding-strip-kept], [hidden], [inert], [aria-hidden=true]";

// A paste may go to a program without bracketed paste. Never send Enter, Tab, escape
// sequences or invisible Unicode. Reject rather than clean up or reinterpret the selection.
export function isCommand(text: string) {
	return text.length <= 512 && /[^ ]/.test(text) && !/[^ -~]/.test(text);
}

function selected() {
	const selection = document.getSelection();
	if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return;
	const range = selection.getRangeAt(0);
	const node = range.commonAncestorContainer;
	const code = (node instanceof Element ? node : node.parentElement)?.closest(block);
	const frame = code?.closest<HTMLElement>(session);
	if (!code || !frame?.dataset.codingSession || code.closest(hidden)) return;
	const text = range.toString();
	if (!isCommand(text) || selection.toString() !== text) return;
	return { range, code, frame, text };
}

type SelectionSource = NonNullable<ReturnType<typeof selected>>;

function target({ code, frame }: SelectionSource) {
	const sessionId = frame.dataset.codingSession;
	if (
		!sessionId ||
		!code.isConnected ||
		code.closest(session) !== frame ||
		!code.matches(block) ||
		code.closest(hidden)
	)
		return;
	const screens = frame.querySelectorAll<HTMLElement>("[data-terminals-pane] [data-terminal]");
	if (screens.length !== 1) return;
	const screen = screens[0];
	const id = screen.dataset.terminal;
	if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || screen.dataset.terminalState !== "connected") return;
	if (screen.closest(session) !== frame || screen.closest(hidden)) return;
	const rect = screen.getBoundingClientRect();
	if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) return;
	if (rect.right <= 0 || rect.left >= innerWidth) return;
	if (!screen.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) return;
	const input = screen.querySelector<HTMLTextAreaElement>("textarea[data-terminal-input]");
	if (!input || input.readOnly || input.disabled) return;
	const pane = screen.closest("[data-terminals-pane]")!;
	const footer = pane.querySelector(`[data-terminals-footer="${id}"]`);
	if (!footer || footer.querySelector("[data-terminals-watching], [data-terminals-exit]")) return;
	const where = footer.querySelector<HTMLElement>("[data-terminals-where]")?.title;
	const name = pane.querySelector<HTMLElement>(`[data-terminals-item="${id}"] [title]`)?.title;
	return { id, input, sessionId, where, name };
}

type Target = NonNullable<ReturnType<typeof target>>;

export function sameTarget(before: Target, now?: Target) {
	return (
		!!now &&
		before.input === now.input &&
		before.id === now.id &&
		before.sessionId === now.sessionId &&
		before.where === now.where &&
		before.name === now.name
	);
}

// Pi listens directly on the field. Its paste handler applies Ghostty's encoding and
// prevents default. Never write to the system clipboard, synthesize keys or retry.
function paste(input: HTMLTextAreaElement, text: string) {
	try {
		const data = new DataTransfer();
		data.setData("text/plain", text);
		const event = new ClipboardEvent("paste", { clipboardData: data, cancelable: true });
		return event.clipboardData?.getData("text/plain") === text && !input.dispatchEvent(event);
	} catch {
		return false;
	}
}

function button(label: string) {
	const element = document.createElement("button");
	element.type = "button";
	element.textContent = label;
	return element;
}

function review(dialog: HTMLDialogElement, source: SelectionSource) {
	const to = target(source);
	const cancel = button(to ? "Cancel" : "Close");
	cancel.autofocus = true;
	cancel.onclick = () => dialog.close();
	const note = document.createElement("p");
	note.setAttribute("role", "status");
	note.textContent = "Open a connected, writable terminal beside this chat, then select the command again.";
	dialog.replaceChildren(note, cancel);
	if (to) {
		const heading = document.createElement("strong");
		heading.textContent = `Paste into terminal ${to.id}?`;
		const command = document.createElement("pre");
		command.textContent = source.text;
		note.textContent =
			"Check the command and the active prompt. No Enter is sent, but a running program may act on pasted text immediately.";
		const send = button("Paste without Enter");
		send.onclick = (event) => {
			if (!event.isTrusted || !dialog.open || send.disabled) return;
			send.disabled = true;
			if (!sameTarget(to, target(source)) || source.range.toString() !== source.text) {
				note.textContent = "The selection or terminal changed. Nothing was pasted.";
			} else if (!paste(to.input, source.text)) {
				note.textContent = "Couldn't confirm the paste. Check the terminal before trying again.";
			} else dialog.close();
		};
		dialog.prepend(heading);
		// The program can supply its title. Keep it separate from the ID and the command.
		const label = [to.name?.slice(0, 100), to.where].filter(Boolean).join(" · ");
		if (label) {
			const location = document.createElement("p");
			location.textContent = label.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "�");
			heading.after(location);
		}
		note.before(command);
		dialog.append(send);
	}
	dialog.showModal();
}

export function installCommands() {
	const controller = new AbortController();
	const { signal } = controller;
	const action = button("Send to terminal…");
	action.className = "terminal-plus-send";
	const dialog = document.createElement("dialog");
	dialog.className = "terminal-plus-review";
	dialog.setAttribute("aria-label", "Send command to terminal");
	dialog.onclose = () => {
		dialog.replaceChildren();
		dialog.remove();
	};
	const hide = () => action.remove();
	// Keep the selection until the click, and read it again before asking for confirmation.
	action.onmousedown = (event) => event.preventDefault();
	action.onclick = (event) => {
		if (!event.isTrusted || dialog.open || !action.isConnected) return;
		const source = selected();
		hide();
		if (!source) return;
		document.body.append(dialog);
		review(dialog, source);
	};
	document.addEventListener(
		"selectionchange",
		() => {
			hide();
			if (dialog.open) return;
			const source = selected();
			if (!source) return;
			const rect = source.range.getBoundingClientRect();
			if (!rect.width || !rect.height) return;
			document.body.append(action);
			action.style.left = `${Math.max(4, Math.min(rect.left, innerWidth - action.offsetWidth - 4))}px`;
			const above = rect.top - action.offsetHeight - 6;
			action.style.top = `${above >= 0 ? above : rect.bottom + 6}px`;
		},
		{ signal },
	);
	window.addEventListener(
		"keydown",
		(event) => {
			if (event.key === "Escape") hide();
		},
		{ signal },
	);
	window.addEventListener("blur", hide, { signal });
	window.addEventListener("resize", hide, { signal });
	window.addEventListener("scroll", hide, { capture: true, signal });
	return () => {
		controller.abort();
		hide();
		dialog.close();
		dialog.remove();
	};
}
