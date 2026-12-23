# Terminal Plus

Open URLs directly from the [Pi Roam](https://pi.dev/) Terminals pane. Hold **⌘ on macOS** or **Ctrl on Linux and Windows**, move the pointer over a URL and click to open it in a new browser tab. Ordinary clicks still go to the terminal.

## Install

Requires Pi Roam 1.10 or later in the 1.x series with **Terminals** enabled. In **Plugins → Add plugin**, enter `git:github.com/rolandkakonyi/pi-roam-terminal-plus`, or run:

```sh
pi-roam plugin install git:github.com/rolandkakonyi/pi-roam-terminal-plus
```

To try it, print a link in a terminal:

```sh
printf 'Docs: https://example.org/\n'
```

Move the pointer over the URL while holding the modifier. The cursor changes to a hand when a link is detected. Turn off **Terminal Plus** in Plugins to restore the original behavior.

## What counts as a link?

- Visible `http://` and `https://` URLs, including colorized output and soft wraps within the viewport. Trailing punctuation is trimmed heuristically.
- `http://localhost:3000` opens on the **browser's** machine. The plugin does not forward remote ports.
- Bare domains, file paths and hidden OSC 8 destinations aren't supported.

Detection happens in the browser, without sending terminal text to a service. Only open links you trust. The plugin relies on the terminal's rendered HTML, which can change between Pi Roam versions.

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
