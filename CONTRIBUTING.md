# Contributing to Branchray

Start with the Meridian demo. Open **Impact**, select the first affected read and check that the source pane lands on line 11 of `CheckoutForm.tsx`. This path exercises the parser, graph, review and workspace together.

## Local setup

Use Node.js 22.16 or later, npm, Git and Chrome.

```sh
npm ci
npm run dev
```

For the production workflow, run `npm run build` and open `dist/index.html` directly. The same analysis engine serves the browser worker and the CLI. Keep analysis local and avoid executing project code.

## Reporting a problem

Choose **Bug report** or **Feature request** in GitHub Issues. Include the version, input method and shortest reproducible example. For a missing edge, show the import, request and route. For an incorrect finding, include the old response, new response and surviving read. Mention any relevant notes under **Indexed**.

Use invented data. Generated HTML contains indexed source, and JSON, screenshots and traces may contain private project details. Keep local outputs in the ignored `.branchray/` directory.

## Preparing a pull request

1. Keep changes focused on one behavior. Describe how to reproduce the issue and the result after the change.
2. For analysis changes, add a minimal fixture in `tests/analysis.test.ts` and cover an ambiguous or unrelated case. For a workspace change, exercise it through the offline app in a Playwright test.
3. Run the checks below. Include the commands and results in the pull request, with a demo screenshot for visible changes.

```sh
npm run format:check
npm run check
```

`npm run check` runs Node tests, type checking, the production build and offline browser tests. To use Playwright's Chromium, run `npx playwright install chromium` and set `BRANCHRAY_BROWSER` to `chromium`. CI uses this option on Linux, macOS and Windows.

If you change release contents, update the file lists in `package.json` and `scripts/release.mjs`, then run `npm run release` and inspect the archives. Keep generated reports, dependency trees and build outputs out of commits.
