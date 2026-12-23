import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useRegistry } from "@earendil-works/pi-roam/v1/web";
import { FileLinkingContext, FileLinks } from "@earendil-works/pi-roam/v1/web/files";
import { type ComposerButtonProps, SessionParts, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBrowserAction } from "./browser.ts";
import { loopbackPort } from "./forwarding.ts";
import { ForwardPicker } from "./forwards.tsx";
import { describe, type Link, navigation, openExternal, type Place } from "./links.ts";
import { revealColumn } from "./ranges.ts";
import { destination, repository } from "./targets.ts";

type Menu = { link: Link; at: Place };
type Scope = { session: SessionId; conversation: ConversationKey };

export function NavigationBridge({ where: { session, conversation } }: ComposerButtonProps) {
	if (!session || conversation === undefined) return null;
	return (
		<FileLinks session={session}>
			<Frame key={`${session}:${conversation}`} session={session} conversation={conversation} />
		</FileLinks>
	);
}

function Frame({ session, conversation }: Scope) {
	const marker = useRef<HTMLSpanElement>(null);
	const files = useContext(FileLinkingContext);
	const browser = useBrowserAction(session, conversation, useSessionSide(), useRegistry(SessionParts));
	const [menu, setMenu] = useState<Menu>();
	// Browser-only choice for this frame. Do not fetch a potentially secret-bearing .git/config.
	const [repo, setRepo] = useState<string>();
	useLayoutEffect(() => {
		const el = marker.current;
		const frame = el?.closest<HTMLElement>("[data-coding-session]");
		if (
			frame?.dataset.codingSession !== session ||
			!el?.closest('[data-pane="transcript"], [data-coding-strip-body="transcript"]')
		)
			return;
		let cancel: (() => void) | undefined;
		navigation.set(frame, {
			repo,
			menu: (link, at) => setMenu({ link, at }),
			file:
				files &&
				(({ target, span }) => {
					if (target.kind !== "file") return;
					cancel?.();
					files.open(target.path, target.line, span);
					if (target.line && target.column) cancel = revealColumn(frame, target.path, target.line, target.column);
				}),
		});
		return () => {
			cancel?.();
			navigation.delete(frame);
		};
	}, [files, session, repo]);
	return (
		<>
			<span hidden data-terminal-plus-nav="" ref={marker} />
			{menu &&
				createPortal(
					<LinkMenu
						key={`${menu.at.x}:${menu.at.y}:${menu.link.text}`}
						{...menu}
						session={session}
						repo={repo}
						choose={setRepo}
						browser={browser}
						close={() => setMenu(undefined)}
					/>,
					document.body,
				)}
		</>
	);
}

type MenuProps = Menu & {
	session: SessionId;
	repo?: string;
	choose: (value: string) => void;
	browser?: (url: string) => void;
	close: () => void;
};

function LinkMenu({ link, at, session, repo, choose, browser, close }: MenuProps) {
	const root = useRef<HTMLDivElement>(null);
	const [error, setError] = useState("");
	const [forward, setForward] = useState(false);
	const [editing, edit] = useState(false);
	const [value, setValue] = useState(repo ?? "");
	const { target } = link;
	const url = destination(target, repo);
	const scoped = target.kind === "github" && !target.repo;
	const picking = scoped && (!url || editing);
	const loopback = url && loopbackPort(url) !== undefined;
	useLayoutEffect(() => {
		const el = root.current!;
		function place() {
			el.style.left = `${Math.max(6, Math.min(at.x, innerWidth - el.offsetWidth - 8))}px`;
			el.style.top = `${Math.max(6, Math.min(at.y, innerHeight - el.offsetHeight - 8))}px`;
		}
		place();
		const observer = new ResizeObserver(place);
		observer.observe(el);
		const ctrl = new AbortController();
		const capture = { capture: true, signal: ctrl.signal };
		window.addEventListener(
			"pointerdown",
			(event) => {
				if (!el.contains(event.target as Node)) close();
			},
			capture,
		);
		window.addEventListener(
			"keydown",
			(event) => {
				if (event.key === "Escape") {
					event.stopPropagation();
					close();
				}
			},
			capture,
		);
		window.addEventListener("resize", place, capture);
		// Don't focus an Open button: a stray Enter should not follow a hidden link.
		(el.querySelector<HTMLElement>("input,select") ?? el).focus({ preventScroll: true });
		return () => {
			ctrl.abort();
			observer.disconnect();
		};
	}, [at, picking, forward]);

	function open(address: string) {
		openExternal(address);
		close();
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(url ?? link.text);
			close();
		} catch {
			setError("Clipboard unavailable. Select the address above to copy it.");
		}
	}
	return (
		<div
			ref={root}
			role="dialog"
			tabIndex={-1}
			aria-label="Terminal link"
			data-terminal-plus-menu=""
			onClickCapture={(e) => {
				if (!e.isTrusted) e.stopPropagation();
			}}
			onMouseDown={(e) => e.stopPropagation()}
			onKeyDown={(e) => e.stopPropagation()}
		>
			{target.kind === "web" && target.hidden && <strong>Check the destination of this terminal link</strong>}
			<code dir="ltr">{describe(link, repo)}</code>
			{forward && url ? (
				<ForwardPicker session={session} url={url} close={close} />
			) : picking ? (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						e.stopPropagation();
						if (!e.isTrusted) return;
						const valid = repository(value);
						if (!valid) return setError("Enter owner/repository.");
						const address = destination(target, valid);
						if (!address) return;
						choose(valid);
						open(address);
					}}
				>
					<label>
						GitHub repository for this session view
						<input
							placeholder="owner/repository"
							autoComplete="off"
							value={value}
							onChange={(e) => setValue(e.target.value)}
						/>
					</label>
					<button type="submit">Use repository and open</button>
				</form>
			) : (
				<>
					{url && (
						<button type="button" onClick={() => open(url)}>
							{loopback ? "Open on browser device" : "Open in new tab"}
						</button>
					)}
					{target.kind === "file" && (
						<button
							type="button"
							onClick={() => {
								const frame = link.span.closest("[data-coding-session]");
								const openFile = frame && navigation.get(frame)?.file;
								if (openFile && frame?.getAttribute("data-coding-session") === session) {
									openFile(link);
									close();
								} else setError("The terminal changed. Reopen the link.");
							}}
						>
							Open in session files
						</button>
					)}
					<button type="button" onClick={copy}>
						{url ? "Copy link address" : "Copy path"}
					</button>
					{url && browser && (
						<button
							type="button"
							onClick={() => {
								close();
								browser(url);
							}}
						>
							Open in Pi Roam Browser
						</button>
					)}
					{loopback && (
						<button type="button" onClick={() => setForward(true)}>
							Open via port forward…
						</button>
					)}
					{scoped && (
						<button type="button" onClick={() => edit(true)}>
							Change GitHub repository…
						</button>
					)}
				</>
			)}
			{error && <span role="alert">{error}</span>}
			<button type="button" onClick={close}>
				Cancel
			</button>
		</div>
	);
}
