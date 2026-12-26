# v0.1.0 validation

## Known field change

The Meridian fixture contains 22 files, 63 symbols, 52 connections and 12 routes. The comparison checks 29 response fields. The only removed field is `order_number` on `POST /api/orders`. The test asserts both surviving reads, in `CheckoutForm.tsx` at line 11 and `QuickBuyButton.tsx` at line 8. The browser suite opens those locations from the report and inspects the controller diff.

## Public source snapshots

These Windows runs read tracked source from the commits below through Git. File counts include supported inputs admitted by the importer. Connections include module imports as well as calls, routes and other relationships. Notes are parser and coverage diagnostics.

| Repository at tested commit | Files | Symbols | Connections | Routes | HTTP calls matched / identified | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Laravel React Starter Kit](https://github.com/laravel/react-starter-kit/tree/f7ff694225c3bfc8de436ef1f9b5bc3cac3443ef) | 145 | 408 | 645 | 6 | 0 / 0 | 0 |
| [Pterodactyl Panel](https://github.com/pterodactyl/panel/tree/b75bb8801781ba9264b097ddc36a43dcde378e90) | 2,370 | 8,602 | 14,076 | 275 | 0 / 2 | 7 |
| [TanStack Query](https://github.com/TanStack/query/tree/2729d8771db4a75558ecacb68cbf365fdeea5039) | 2,200 | 3,578 | 9,716 | 0 | 0 / 225 | 251 |

- **Starter Kit** uses Inertia. Branchray indexed 167 components. Inertia page props fall outside the HTTP matcher.
- **Panel** exercises `@/` imports under `resources/scripts`. Both identified calls come from a test. Generated SDK calls and custom route prefixes limit matching. The seven notes cover two unmatched calls, three dynamic requests, one dynamic route and a PHP parse error in `ServerResource.php` at line 128.
- **Query** includes client examples and tests without a Laravel backend. The notes cover 225 unmatched calls and 26 dynamic requests.

All three snapshots produced zero matched client-to-route calls. They exercise indexing and reveal coverage gaps. The controlled Meridian comparison provides the positive field-level check. A clean review requires inspecting coverage before drawing conclusions.

## Reproduce a snapshot

From the Branchray source tree, run `npm ci` and `npm run build`. The following example reads one pinned Git tree. Use the repository URL and full commit from another row to repeat it for that project. The commands keep the local checkout and report inside the ignored directory.

```sh
node -e "require('node:fs').mkdirSync('.branchray', { recursive: true })"
git clone --no-checkout https://github.com/laravel/react-starter-kit.git .branchray/starter
node bin/branchray.mjs .branchray/starter --head f7ff694225c3bfc8de436ef1f9b5bc3cac3443ef --json > .branchray/starter.json
node bin/branchray.mjs .branchray/starter --head f7ff694225c3bfc8de436ef1f9b5bc3cac3443ef --out .branchray/starter.html
```

Open the HTML report, select **Indexed** and inspect the totals and notes. In JSON, count `graph.nodes`, `graph.edges`, `graph.routes`, `graph.calls` and `graph.diagnostics`. A matched call has a `route` identifier. Each comparison needs a base snapshot for removal findings.
