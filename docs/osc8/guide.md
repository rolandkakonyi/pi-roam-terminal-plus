# OSC 8: proposed Pi Roam renderer support

**Stock Pi Roam 1.10.0 and 1.11.0 render the label, but don't expose the target to plugins.** Installing Terminal Plus alone does not change this. For example, this prints `Docs` without a visible URL:

```sh
printf '\033]8;;https://example.org/\033\\Docs\033]8;;\033\\\n'
```

[The companion diff](pi-terminals.patch) targets `apps/roam/plugins/terminals/` in the upstream [Pi repository](https://github.com/earendil-works/pi). It is a proposal for a Pi build, not a plugin installation step. Do not patch a running installation. A public, typed lookup on the terminal view would also work in place of the event.

## Contract

Terminal Plus dispatches a bubbling `pi-terminal-hyperlink` CustomEvent from the hit span with `detail: { offset }` (UTF-16 within the span, zero for boxed glyphs). The patched renderer synchronously sets `detail.link = { uri, start, end }` if it finds an OSC 8 link. The range is UTF-16 in the **row's** `textContent`, end exclusive. Adjacent cells with the same URI form one range regardless of style or OSC ID; wraps are highlighted one row at a time.

The renderer asks [libghostty-vt](https://github.com/ghostty-org/ghostty/blob/vt-1.0.1/include/ghostty/vt/grid_ref.h) about viewport cells on demand. No target is stored on the DOM or scanned during redraw. Stale frames, empty boxes and URIs the parser discards or the bounded buffer cannot hold yield no metadata; ordinary visible-text detection still applies. Treat both the URI and label as untrusted. Terminal Plus previews accepted HTTP(S) destinations and offers the link menu instead of opening a hidden target directly.

## Verify in isolation

From this checkout with Node 26, the existing development dependencies, GNU `patch` and Chrome (`CHROME` can name another Chromium binary):

```sh
bash docs/osc8/check.sh
# Or pass the root of another @earendil-works/pi-roam package:
bash docs/osc8/check.sh /path/to/pi-roam
```

The check patches only temporary source copies, type-checks them, and runs the actual renderer, bundled Ghostty WASM and Terminal Plus hover handler in headless Chrome. It checks styled and wide labels, neighboring links, target-only changes, wraps, scrollback and stale frames. It does not start Pi or navigate to any link.
