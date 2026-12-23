# Terminal Plus

Open URLs directly from the [Pi Roam](https://pi.dev/) Terminals pane. Hold **⌘ on macOS** or **Ctrl on Linux and Windows**, move the pointer over a URL and click to open it in a new tab. Pi Roam for Mac opens the link in your default browser. Ordinary clicks still go to the terminal.

![Ctrl-clicking the local development URL in Pi Roam opens the Studio preview in a new browser tab.](https://raw.githubusercontent.com/rolandkakonyi/pi-roam-terminal-plus/main/assets/terminal-plus.gif)

## Install

Requires Pi Roam 1.10 or later in the 1.x series with **Terminals** enabled. In **Plugins → Add plugin**, enter `npm:pi-roam-terminal-plus`, or run:

```sh
pi-roam plugin install npm:pi-roam-terminal-plus
```

To install from GitHub instead, use `git:github.com/rolandkakonyi/pi-roam-terminal-plus` as the source. Use only one source at a time.

To try it, print a link in a terminal:

```sh
printf 'Docs: https://example.org/\n'
```

Hold **⌘** (macOS) or **Ctrl** (Linux and Windows) over the URL. The link is underlined and the cursor changes to a hand. Release the key to remove the underline. Turn off **Terminal Plus** in Plugins to restore the original behavior.

## What counts as a link?

- Visible `http://` and `https://` URLs, including colorized output and soft wraps within the viewport. Trailing punctuation is trimmed heuristically.
- `http://localhost:3000` opens on the **browser's** machine. The plugin does not forward remote ports.
- Bare domains, file paths and hidden OSC 8 destinations aren't supported.

Detection happens in the browser, without sending terminal text to a service. Only open links you trust. The plugin relies on the terminal's rendered HTML, which can change between Pi Roam versions.

[Contributing](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/rolandkakonyi/pi-roam-terminal-plus/blob/main/LICENSE)
