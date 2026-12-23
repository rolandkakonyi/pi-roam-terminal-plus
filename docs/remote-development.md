# Remote development in Terminal Plus

**Decision:** Offer existing port forwards by explicit machine choice. Do not infer the terminal’s machine. Automatic routing, terminal badges, accents and terminal-relative file navigation are proposed follow-ups, not part of the picker.

## Three different places

The browser, **This device** (the machine running Pi), and the terminal’s machine can all differ. A session on This device can have a terminal on a Radius machine and another on an SSH host. Both could print `http://localhost:5173/`. Ordinary browser navigation reaches the browser’s loopback, not necessarily either server.

Pi Roam 1.10 and 1.11 expose `TerminalId` (`/v1/terminals`) and the `TerminalsPane` side token (`/v1/web/terminals`), but no public terminal → machine or current directory lookup. The rendered `data-terminal` is a DOM detail, not a location contract. `useConversationLocation` describes a conversation, not an individual terminal. Never substitute it, parse a prompt or title, or import Pi’s private terminal objects. Even a reliable terminal host would not identify a nested `ssh` or container shell.

## 1. Explicit port forwards

From the link menu for `http://localhost:5173/docs?q=a#intro`, choose **Open via port forward…**. Select the machine running the server, review its existing forward for port 5173 and the full destination, then confirm **Open owner link in new tab**. Changing the machine updates the preview, not the browser. The ordinary open and copy actions still use the original URL.

- `forwarding.ts` accepts HTTP(S) loopback hosts (`localhost`, IPv4 127/8, IPv6 `::1`) and matches the effective port, including defaults 80/443. It uses only an origin-only owner URL. Preserve path, query and fragment without letting a leading `//` change the origin. Reject credentials, non-web URLs and HTTPS downgrades.
- `forwards.tsx` uses `useMachines(session)` from `/v1/web/environments` and `useThings(session, { kind: PortsKind })` from `/v1/web`. Resolve the effective visible setting, then `useHeld(ForwardsOn, { workspace: session, forwards, machine }, ["status", "forwards"])` for **only the selected machine**. Both contracts are from `/v1/ports`. There is one forward per machine and port. Its existence does not prove which program is listening.
- Pi checks Read on the forwards setting and visibility of the machine. The picker additionally requires a signed-in Pi owner. Never use `publicUrl`, even when `url` is absent; indicate if the port is already public. No creating, changing, sharing or closing forwards. No agent tools, shell commands, network probes or persisted link history. The destination server receives the path and query; review sensitive values before confirming.
- With no match, an offline or unsupported machine, a missing plugin or a denied hold, do not redirect elsewhere. Owners manage forwards in **Global Settings → Agent tools → Port forwards**. Some machine kinds (notably SSH) have no carrier; Radius availability depends on the connection. Closing the menu drops the picker and its live subscriptions.

## 2. Identity before decoration

Request an upstream session-scoped, permission-checked terminal context: terminal ID, machine ID, launch folder, optional current directory with freshness, and a supported place for a badge. Until then, label a manual choice as a **destination**, not the host. A machine chosen for one link must not silently become the default for another.

With that context, match the machine ID to `useMachines(session)` for a live name and availability. Identify This device by the `ThisDevice` thing (`/v1/environments`), not its translated name. Show a text badge such as **build-box · offline** next to terminal controls. Offer an optional local-only accent on the badge or border; keep text visible in high contrast and leave ANSI colors, selection and focus untouched. On revocation or terminal switch, clear stale labels and pending actions. A confirmed host can suggest a forward; keep the explicit destination review.

## 3. Open a path on the same machine

Start with absolute paths and an explicit destination or verified terminal machine. Show **Open on build-box** before any lookup. For `src/main.ts:42`, require a confirmed base directory: a launch folder may be stale after `cd`, and older output may predate the current directory. Otherwise offer copy or a folder picker. Do not execute shell expansion.

Use the session area’s `useSessionSide()` (`/v1/web/transcript`), not a global pane search. On activation, hold `Files` (`/v1/files`) for `{ workspace: session, machine }` and call `info` for the full path. Use the resolved entry’s path with `/v1/web/files`:

- File: `side.open(FilePane, { machine, path }, { pending: true })`.
- Directory: `side.open(FilesPane, { spot: { machine, path } })`.

`FileLinks` targets the session start machine; it is not a general machine-specific opener. The public `FilePane` spot takes no line or column. Retain those in the copied text rather than promising a jump. Let Files enforce Use versus Read (the place’s folders and uploads only), including symlink resolution. Never retry a denied path on another machine. Show a local failure or offer copy if the area, permission or machine disappears.

**Acceptance checks:** two machines with the same port and path; browser on a third device; disabled forwards or a revoked grant while reviewing; unsupported SSH; a missing owner address with a public URL; terminal switches during a file lookup; Read-only access through a symlink outside the session folder. None should cause a silent fallback or an access change.

Contract paths above are relative to `@earendil-works/pi-roam`. See Pi’s `pi.terminals`, `pi.ports`, `pi.files` and `pi:ui-extension-points` docs.
