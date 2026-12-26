# Branchray v0.1.0

Branchray is a local code explorer for React and Laravel. Follow a request into a controller, compare its response with an earlier revision and open the components that still read a removed field.

## Try the first release

Open `branchray-0.1.0.html` in desktop Chrome and select **Impact**. In the included Meridian demo, `POST /api/orders` now returns `reference`. The two reads of `order_number` lead to `CheckoutForm.tsx:11` and `QuickBuyButton.tsx:8`.

## Included

- An offline workspace with folder and ZIP import, symbol and file search, a dependency graph, source inspection and SVG, PNG and JSON export.
- Local comparison of folders, Git revisions and working trees through a Node.js CLI, with exit codes for automated checks.
- Field and endpoint removal findings with links to the source and affected readers. The analyzer resolves common Laravel aliases under `resources/js` and `resources/scripts` and distinguishes Axios clients from named helpers.

## Choose an asset

| File | Use |
| --- | --- |
| `branchray-0.1.0.html` | Open the app and demo offline. |
| `branchray-0.1.0.tgz` | Install the bundled CLI with Node.js 22.16 or later. |
| `branchray-0.1.0-source.zip` | Build from the source, lockfile, examples and tests. |
| `SHA256SUMS.txt` | Check the three downloads against their SHA-256 digests. |

Generated reports embed project source. Use the private output directory in the [CLI instructions](README.md#cli). Generated SDKs, dynamic URLs, custom prefixes and conditional responses can leave gaps. Check the index notes and [validation results](docs/validation.md) when interpreting a clean review.
