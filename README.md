# ![Branchray — Trace React requests into Laravel](docs/banner.png)

**Branchray is an offline code explorer for React and Laravel.** Follow a request from a component to its PHP controller, compare two versions of the response, and jump to the lines that still read a removed field.

**[Download the offline app](https://github.com/Sukunajjk/branchray/releases/download/v0.1.0/branchray-0.1.0.html)** · [Release notes](https://github.com/Sukunajjk/branchray/releases/tag/v0.1.0) · [CLI](#cli) · [Analysis coverage](#what-analysis-covers) · [Contributing](CONTRIBUTING.md)

## Try the demo

Open the downloaded HTML file in desktop Chrome. It includes the app, the analysis worker and a sample store called Meridian. You can use it offline without installing Node.js, PHP or a database.

The demo opens on `POST /api/orders`. The order still goes through, but the confirmation can display **Order confirmed: undefined**. One key changed in the [Laravel controller](https://github.com/Sukunajjk/branchray/blob/v0.1.0/examples/meridian/app/Http/Controllers/OrderController.php#L28).

```diff
- 'order_number' => $order->reference,
+ 'reference' => $order->reference,
```

Select **Impact** to see both places that still expect `order_number`. Select either result to open its source.

![Branchray opens the response diff and follows the two affected reads to their React source lines](docs/walkthrough.gif)

| React source | How it reads the old field |
| --- | --- |
| [CheckoutForm.tsx, line 11](https://github.com/Sukunajjk/branchray/blob/v0.1.0/examples/meridian/resources/js/components/CheckoutForm.tsx#L11) | Uses `order.order_number` in the confirmation message. |
| [QuickBuyButton.tsx, line 8](https://github.com/Sukunajjk/branchray/blob/v0.1.0/examples/meridian/resources/js/components/QuickBuyButton.tsx#L8) | Destructures `order_number` from the result of `createOrder()`. |

Both components call the same [Axios client](https://github.com/Sukunajjk/branchray/blob/v0.1.0/examples/meridian/resources/js/api/orders.ts#L10). Its TypeScript type still declares the old field. Branchray compares the PHP response with the JavaScript reads across that boundary.

[View the full workspace](docs/workspace.png) · [Explore the sample project](https://github.com/Sukunajjk/branchray/tree/v0.1.0/examples/meridian)

## Explore your own project

1. Select **Open project** and choose a folder or ZIP containing the frontend and backend under a common root. Branchray reads the files locally in a browser worker.
2. To review a change, enable **Compare with an earlier version** and select the base folder or ZIP. For Git revisions, use the [CLI](#cli).
3. Search for a route, file or symbol. Select a node to inspect its source, or a connection to see where the request or call happens.
4. Open **Response fields** in the source pane. Select a field to inspect its producer or a read count to find its consumers. Check **Indexed** for matched requests and parser diagnostics.

<details>
<summary>Workspace controls and keyboard shortcuts</summary>

### Navigate the workspace

- Select a node for source, or a connection for the request, call or declaration that links two symbols. Double-click a node or press **Shift + Enter** on it to refocus the graph.
- Drag the canvas to pan. Scroll to zoom at the pointer. With the graph focused, arrow keys pan. Drag a panel divider to resize it and double-click to restore it.
- **Graph settings** changes depth, direction, labels and inferred links. Dashed arrows indicate conventions such as Eloquent table naming. A partial view includes at most 96 nodes and 16 per level. Refocus on a node to explore beyond it.
- Search by symbol, route or filename. Enter `CheckoutForm.tsx:11` to jump to a line. Select a line number to focus its enclosing definition.
- Open **Indexed** in the status bar or **Index** on mobile for parsed file totals, request coverage, diagnostics and license notices.

| Shortcut | Action |
| --- | --- |
| Ctrl / Cmd + K | Search |
| Ctrl / Cmd + O | Open a project |
| Ctrl / Cmd + B | Toggle the explorer |
| I | Change review |
| F | Toggle graph focus |
| + / − / 0 | Zoom in, zoom out, fit |
| Alt + ← / → | Move through navigation history |
| ? / Esc | Show shortcuts, dismiss a dialog or leave focus |

</details>

## CLI

Use Node.js 22.16 or newer. Git comparisons require Git and local revision history. Install the [v0.1.0 CLI](https://github.com/Sukunajjk/branchray/releases/download/v0.1.0/branchray-0.1.0.tgz) in the project you want to inspect, or run `node bin/branchray.mjs` from a built Branchray checkout.

**HTML reports include the full indexed source of both versions.** Add `.branchray/` to the target project's `.gitignore` before generating reports. This repository already ignores it. Keep the directory private, including JSON files that contain project paths and identifiers.

```sh
npm install --save-dev https://github.com/Sukunajjk/branchray/releases/download/v0.1.0/branchray-0.1.0.tgz
node -e "require('node:fs').mkdirSync('.branchray', { recursive: true })"
npx --no-install branchray . --out .branchray/index.html
```

Choose a comparison that fits your checkout. Use a local branch name in place of `main` if needed.

```sh
npx --no-install branchray . --base main --out .branchray/working-tree.html
npx --no-install branchray . --base HEAD~1 --head HEAD --json --check > .branchray/review.json
npx --no-install branchray ./current --base-dir ./previous --out .branchray/comparison.html
```

The positional folder defaults to the current directory. The working tree includes tracked and unignored untracked files when Git can list them. A Git revision supplies tracked files from that commit. `--base` and `--base-dir` are mutually exclusive, as are `--out` and `--json`. The default report path is `branchray.html`. Use `--help` for the complete option list.

With `--check`, exit code **1** means a finding, **0** means no findings, and **2** means an input or execution error. Check `graph.diagnostics`, `baseDiagnostics`, `routesChecked` and `fieldsChecked` when interpreting a clean result. Without a base, the CLI indexes a single snapshot.

### Outputs and source handling

- **HTML** opens in the browser and processes selected files in memory. Reloading returns to the embedded demo or report.
- **SVG and PNG** export the current diagram, including the selected node, filter settings and visible relation labels. **JSON** includes the complete graph, findings and locations. Paths, symbol names, routes and diagnostic text can identify project details.
- Each snapshot admits up to 6,000 files and 24 MiB of UTF-8 code. Files over 512 KiB and binary or invalid UTF-8 content generate skip notes. ZIPs support Store and Deflate, up to 80 MiB and 100,000 entries.
- Inputs include PHP, JS, JSX, TS and TSX, including common module extensions. The importer skips dot paths, dependency and build directories, Blade templates, declaration files and `.min.js` files. Browser selections use the built-in exclusions. The Git-aware CLI also applies Git's ignore rules to untracked files.

## What analysis covers

The Babel and PHP parsers build an index from source without running the selected application. PHP parsing uses 8.3 syntax and the browser lexer assumes 64-bit integers.

| Area | Examples |
| --- | --- |
| Client | ES modules, relative imports, common `@/` and `~/` aliases, named re-exports, functions, JSX, Axios instances, Fetch and URL templates |
| Data flow | JSON decoding, Axios `.data`, destructuring, named members, optional chaining, callbacks, simple React state and JSX props |
| Laravel | HTTP route methods, prefix and controller groups, resource actions, route closures, form requests, injected services, models and migration tables |
| Response | Literal keyed arrays, `response()->json()`, and recognized JSON resource `toArray()` definitions |

A field finding requires a known response in both versions, a removed field, and a matched read in the current client. An endpoint finding requires a removed route and a remaining request that previously matched it. A rename appears as a removal, with the replacement line shown when the diff can pair it. The tool does not infer rename intent or compare field types.

Route matching uses the HTTP method and URL segments. `routes/api.php` gets the conventional `/api` prefix. Literal segments outrank parameters. Generated clients, Inertia props, custom prefixes, external URLs and dynamic response keys can leave gaps.

**Check the matched HTTP calls under Indexed.** With zero matches, the graph can still show imports and routes, but field-level review has no client-to-route links to follow. The three public snapshots tested for v0.1.0 all had zero matches. The Meridian fixture exercises a known removal and two surviving reads. [Validation results and reproduction steps](docs/validation.md)

## Build, test and package locally

```sh
git clone https://github.com/Sukunajjk/branchray.git
cd branchray
npm ci
npm run build
```

Open `dist/index.html` directly from disk, or run `npm run dev` for the development server on `127.0.0.1`.

```sh
npm test
npm run test:e2e
npm run format:check
npm run release
```

`npm test` runs analysis, input and temporary Git fixture tests. `npm run build` type-checks, generates dependency notices and builds the HTML and CLI. Playwright uses installed Chrome with the network offline. To use Playwright Chromium instead, install it with `npx playwright install chromium` and set `BRANCHRAY_BROWSER=chromium` in your shell. The browser suite includes axe scans, real downloads, folder and ZIP imports, responsive layouts, and a CLI-generated report.

`npm run check` runs tests, build and browser checks in sequence. `npm run release` runs that check and writes the standalone HTML, npm tarball, source ZIP and `SHA256SUMS.txt` into `release/`. Verify the files from the release directory with `sha256sum -c SHA256SUMS.txt`, or compare PowerShell `Get-FileHash` output with the manifest.

## Project layout

- `src/core` holds the shared analysis engine, route matching and comparison logic.
- `src/io` handles local input, worker messages and exports. `src/cli` reads the filesystem and Git snapshots.
- `src/graph` computes layout and renders the interactive SVG. `src/ui` and `src/styles` implement the workspace and inspector.
- `tests` contains the analysis and browser suites. Add a small input fixture and a regression test when extending a parser pattern.

## Contributing and license

For a missing link, share a minimal example of the request, route and response you expected Branchray to connect. Keep reports and private project files out of public issues.

[Contributing guide](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
