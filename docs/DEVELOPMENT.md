# Development

## Requirements

Node.js 20 or newer and npm.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the extension in Chrome with hot reload |
| `npm run dev:firefox` | Run in Firefox |
| `npm run dev:demo` | Run the landing page and demo |
| `npm run compile` | Type check |
| `npm test` | Run the tests |
| `npm run build`, `build:edge`, `build:firefox` | Production builds in `.output/` |
| `npm run build:demo` | Static demo site in `demo-dist/` |
| `npm run release` | Zip packages for Chrome, Edge and Firefox in `.output/` |
| `npm run assets` | Regenerate the icon and illustrations |
| `npm run check` | Everything above that must pass before a release |

## Tests

Vitest and React Testing Library. Core logic is tested directly. The dashboard and popup are tested in jsdom against `FakeBrowserAdapter` and an in memory `StorageManager`, so tests exercise real flows without a browser.

## Manual check before a release

Automated tests cannot replace trying the real thing. In each of Chrome, Edge and Firefox:

1. Install the build. The popup opens and shows the empty state.
2. Create a workspace from the popup and save the open tabs. Browser internal pages are reported and skipped.
3. Open the full view. The workspace shows the saved tabs with titles and icons.
4. Restore the workspace in a new window. Current tabs stay open and order is preserved.
5. Restore again in the current window. Already open tabs are skipped.
6. Save a snapshot, close some tabs, restore the snapshot.
7. Drag a tab to reorder it and into a collection. Try the same with the tab menu and the keyboard.
8. Restart the browser. Everything is still there.
9. Export, delete all data, import the export.
10. Reload the extension while the popup is open and while a restore runs, then check the data again.

## Adding a feature

1. Put the logic in `src/core` as a function over `Database`, and cover it with tests.
2. Call it from the interface through `mutate` or `attempt` so errors are shown.
3. Update [FEATURES.md](FEATURES.md) and the privacy notes if permissions change.
