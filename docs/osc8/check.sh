#!/usr/bin/env bash
# Run from the Terminal Plus checkout. Patch only a temporary copy of three Pi modules.
set -eu
roam=${1:-node_modules/@earendil-works/pi-roam}
src=$roam/plugins/terminals
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$src"/{ghostty.ts,screen.ts,row-drawing.ts,terminal.module.css,vendor/ghostty/ghostty-vt.wasm} "$tmp/"
cp links.ts ranges.ts targets.ts "$tmp/"
patch --batch --fuzz=0 -d "$tmp" -p5 < docs/osc8/pi-terminals.patch
node_modules/.bin/tsc --ignoreConfig --strict --skipLibCheck --noEmit --target es2024 --module esnext \
  --allowImportingTsExtensions "$tmp/screen.ts" "$roam/src/api/v1/web/css.d.ts"
cat > "$tmp/check.js" <<'JS'
import { Ghostty } from './ghostty.ts';
import { Screen } from './screen.ts';
import wasm from './ghostty-vt.wasm';
import { listen, navigation } from './links.ts';

async function check() {
  const ghostty = await Ghostty.load(new WebAssembly.Module(wasm));
  const vt = ghostty.terminal({cols: 16, rows: 3, scrollback: 20});
  document.body.innerHTML = '<div data-coding-session data-terminal><div data-terminal-screen></div></div>';
  const screen = new Screen(document.querySelector('[data-terminal-screen]'));
  navigation.set(document.querySelector('[data-coding-session]'), {menu() {}});
  const stop = listen();
  const write = s => vt.write(new TextEncoder().encode(s));
  const draw = () => screen.draw(vt.frame(), vt, () => {});
  function expect(y, span, offset, uri, start, end) {
    const detail = {offset};
    const target = screen.rows.children[y].children[span];
    target.dispatchEvent(new CustomEvent('pi-terminal-hyperlink', {bubbles: true, detail}));
    const expected = uri ? {uri, start, end} : undefined;
    if (JSON.stringify(detail.link) !== JSON.stringify(expected)) {
      throw Error(`${y}/${span}/${offset}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(detail.link)}`);
    }
  }
  const link = (uri, label) => `\x1b]8;;${uri}\x1b\\${label}\x1b]8;;\x1b\\`;
  const a = 'https://example.org/a';
  const b = 'https://example.org/b';
  write('x' + link(a, 'A\x1b[31m界B\x1b[0m') + link(b, 'C') + '!');
  draw();
  expect(0, 0, 0);
  expect(0, 0, 1, a, 1, 4);
  expect(0, 1, 0, a, 1, 4);
  expect(0, 2, 0, a, 1, 4);
  expect(0, 3, 0, b, 4, 5);
  expect(0, 3, 1);
  const glyph = screen.rows.children[0].children[1];
  const box = glyph.getBoundingClientRect();
  glyph.dispatchEvent(new PointerEvent('pointermove', {bubbles: true, pointerType: 'mouse',
    clientX: box.left + box.width / 2, [/Mac/.test(navigator.platform) ? 'metaKey' : 'ctrlKey']: true}));
  if (document.querySelector('[data-terminal-plus-preview]')?.textContent !== a) throw Error('Wrong OSC 8 preview');
  stop();
  write('\rx' + link(b, 'A'));
  draw();
  expect(0, 0, 1, b, 1, 2); // same text and spans, new target
  write('\r\n' + ' '.repeat(14) + link(a, 'wrap'));
  expect(0, 0, 1); // old frame while a redraw is pending
  draw();
  expect(1, 0, 15, a, 14, 16);
  expect(2, 0, 0, a, 0, 2);
  write('\r\n');
  draw();
  expect(0, 0, 15, a, 14, 16);
  vt.scroll(-1);
  draw();
  expect(0, 0, 1, b, 1, 2);
  vt.free();
  expect(0, 0, 1);
}
check().then(() => document.body.textContent = 'PASS', e => document.body.textContent = String(e));
JS
node_modules/.bin/esbuild "$tmp/check.js" --bundle --loader:.wasm=binary --outfile="$tmp/out.js" --log-level=error
printf '%s' '<body><script src="out.js"></script>' > "$tmp/index.html"
"${CHROME:-google-chrome}" --headless --disable-background-networking --user-data-dir="$tmp/profile" \
  --dump-dom "file://$tmp/index.html" > "$tmp/result.html"
cat "$tmp/result.html"
grep -q '<body>PASS</body>' "$tmp/result.html"
