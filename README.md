# Terminal Plus

Open URLs directly from the [Pi Roam](https://pi.dev/) Terminals pane. Hold **⌘ on macOS** or **Ctrl on Linux and Windows**, move the pointer over a URL and click to open it in a new tab. Pi Roam for Mac opens the link in your default browser. Ordinary clicks still go to the terminal.

![Ctrl-clicking the local development URL in Pi Roam opens the Studio preview in a new browser tab.](https://raw.githubusercontent.com/rolandkakonyi/pi-roam-terminal-plus/main/assets/terminal-plus.gif)

## Install

Requires Pi Roam 1.10 or later in the 1.x series with **Terminals**, **Files** and **Transcript** enabled. In **Plugins → Add plugin**, enter `npm:pi-roam-terminal-plus`, or run:

```sh
pi-roam plugin install npm:pi-roam-terminal-plus
```

To install from GitHub instead, use `git:github.com/rolandkakonyi/pi-roam-terminal-plus` as the source. Use only one source at a time.

To try it, print a link in a terminal:

```sh
printf 'Docs: https://example.org/\n'
```

Hold **⌘** (macOS) or **Ctrl** (Linux and Windows) over the URL. The link is underlined and the cursor changes to a hand. Release the key to remove the underline. Turn off **Terminal Plus** in Plugins to restore the original behavior.

## Using Terminal Plus

Session actions need a Coding view with the main chat composer mounted.

### Follow links without leaving the terminal

Hold **⌘** or **Ctrl** to preview a destination. Click with the key held to open it. **Right-click** a link for actions such as **Copy link address**. Shift-right-click keeps the native menu. When a terminal program captures the mouse, it keeps its right button.

| Printed text | What happens |
| --- | --- |
| `https://example.org/docs` | Opens a new tab without an opener or referrer. Color changes and soft wraps within the viewport are supported. |
| `src/components/Button.tsx`, `@src/app.ts:42:15` | Opens **session files** at the line. In Pi’s text viewer, the requested character flashes briefly. Lines and UTF-16 columns start at 1. |
| `org/repo#1234`, `org/repo@a1b2c3d` | Opens the issue, pull request or commit on GitHub. |
| `#1234`, `a1b2c3d` | Asks for `owner/repository` the first time. The choice lasts only for this session view. Right-click a bare reference to change it. |
| `localhost:3000`, `http://127.0.0.1:8080` | Opens on **your browser’s device** by default. A bare loopback port uses HTTP. See below for remote servers. |

Detection is local and heuristic. The plugin does not fetch link previews, read Git remotes, or run shell commands to find files. Paths with spaces, `~` expansion and arbitrary URI schemes are not supported. Session files use Pi’s session location, which can differ from a shell after `cd`, SSH or a machine switch. Column highlighting is best effort; opening the line uses Pi’s file API.

**Open in Pi Roam Browser** appears when the [Browser plugin](https://github.com/rolandkakonyi/pi-roam-browser) is enabled. This navigates the Browser pane on the Pi server and takes manual control, pausing agent browser tools. If Chromium isn't ready, the address field has a draft, or the target pane can't be confirmed, you may need to enter the URL yourself.

**Open via port forward…** lets the signed-in owner select a machine and review an existing forward for that port. Check the final address, including any query string. Terminal Plus never creates or shares a forward and never chooses a public sharing URL. Pi 1.10–1.11 doesn't expose the terminal’s machine, so automatic forwarding would risk opening the wrong server. See the [remote development design](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/docs/remote-development.md).

**OSC 8:** stock Pi 1.10–1.11 exposes only the displayed text. Hidden destinations require [renderer support](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/docs/osc8/guide.md). With the proposed companion patch, Terminal Plus shows the actual HTTP(S) destination and asks you to choose an action. The plugin never patches Pi itself.

### Bring terminal output into chat

Select output to reveal **Copy**, **Copy as Markdown**, **Attach output**, **Ask Pi**, **Explain command**, **Explain error** and **Fix this**. Hold Shift to select when a program owns the mouse. Press Escape to dismiss the toolbar.

Attach adds a fenced text block to the existing draft. The other chat actions add a question or request along with the block. **Nothing is sent automatically.** Review the draft, remove secrets and check for misleading instructions before sending. With no writable chat, only copy actions are available.

### Bring a command back to the terminal

1. Open a connected, writable terminal beside the chat. Check that the foreground program is the shell you expect.
2. Select a single line in a finished reply’s code block (up to 512 printable ASCII characters, without a newline).
3. Choose **Send to terminal…**, check the exact command and destination, then choose **Paste without Enter**.

The plugin rechecks the terminal before pasting. It doesn't overwrite the clipboard or press Enter. **A running program can still act on pasted text immediately.** Code blocks aren't necessarily shell commands, so review what you select.

Some actions depend on Pi Roam’s rendered HTML and may be unavailable if it changes. Tested with Pi Roam 1.10 and 1.11.

[Contributing](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/LICENSE)
