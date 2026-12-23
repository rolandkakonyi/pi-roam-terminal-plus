# Contributing to Terminal Plus

Small fixes and documentation improvements can go straight to a pull request. Discuss larger features, API changes or architecture changes in [GitHub Issues](https://github.com/rolandkakonyi/pi-roam-terminal-plus/issues) first.

## Run locally

From the repository root, use Node.js 26.15.1 (see `.nvmrc`) and npm 12:

```sh
npm ci --ignore-scripts
npm test
npm run check
```

`npm test` checks link parsing, link destinations, forwarding, draft formatting and command safeguards. `npm run check` type-checks the plugin and runs Pi Roam's plugin validator. Neither command needs a running server or credentials. There's no separate build or lint step.

For pointer or rendering changes, try the [README example](README.md#install) with your checkout loaded in a disposable Pi Roam instance. Check a narrow pane and a URL split by color changes. Confirm that modifier-click opens a single tab, regular selection still copies text and dragging doesn't open a link. Also test in the native Pi Roam Mac app: ⌘-click `https://example.org/` and confirm it opens once in the default browser while the app stays on the terminal. A browser-only test won't catch differences in how the Mac app handles new windows. Say which browsers and platforms you tested.

## Make a focused change

Keep changes small, follow the existing TypeScript style and explain new dependencies or permissions. Add a regression test when practical and update the docs for behavior changes. Never commit secrets, private URLs or real terminal history. Use synthetic output for examples and screenshots.

AI assistance is welcome. Understand, review and validate everything you submit, including generated code. Follow any applicable repository instructions. Don't submit speculative or unreviewed output.

## Submit a pull request

Use imperative commit messages and one logical change per PR. Describe the problem, result, checks and any gaps. Include screenshots for visual changes, address review feedback and pass any required checks.

## Security and licensing

Do not disclose vulnerabilities in public issues or pull requests. If you need a private reporting channel, request one without sharing details. Contributions are licensed under the [MIT license](LICENSE). Preserve third-party attribution and license notices.
