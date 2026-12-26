<p align="center">
  <img src="docs/assets/icon-512.png" alt="TabGarden icon" width="96" height="96" />
</p>

<h1 align="center">TabGarden</h1>
<p align="center"><strong>A little space for every task.</strong></p>

<p align="center">
  <img src="docs/assets/demo-preview.png" alt="Three groups of browser tabs arranged as separate islands, each for a different task" width="720" />
</p>

TabGarden is an open source browser extension that organizes your tabs into workspaces. Save the tabs you have open, switch to another task, and come back later to exactly where you left off. Everything stays on your device.

Works in **Chrome**, **Microsoft Edge** and **Firefox**. No account, no server, no tracking.

## Try it first

The interactive demo runs in any browser with sample data and a simulated browser window, so nothing touches your real tabs.

```
npm install
npm run dev:demo
```

Or build the static site with `npm run build:demo` (output in `demo-dist/`) and host it anywhere, for example GitHub Pages.

## Features

- Workspaces with a name, description, color and icon, plus archive and sort by name, creation date or last used
- Save the tabs open in your window in order, with titles and website icons
- Pin important tabs, rename them, move them between workspaces, and group them into collections
- Reorder by drag and drop, or with the tab menu if you prefer the keyboard
- Session snapshots with names and dates, restored in this window or a new one
- Restore never closes your current tabs, skips tabs that are already open, asks before opening a large number of tabs, and reports failed tabs one by one
- Search workspaces and saved tabs by name, title or address, with pinned and archived filters
- A compact popup for quick saves and switching, and a full page for organizing
- Export everything as JSON, import it back with validation, or delete all data

See [docs/FEATURES.md](docs/FEATURES.md) for details.

## Install

See [docs/INSTALLATION.md](docs/INSTALLATION.md) for step by step instructions for each browser. In short, build or download the package, then load it as an unpacked extension (Chrome, Edge) or as a temporary add-on (Firefox).

## Privacy

TabGarden keeps your workspaces in your browser's local extension storage. It requests only the `tabs` permission (to read titles and addresses of open tabs and to open saved ones) and the `storage` permission. It never reads page contents or browsing history and never sends data anywhere. See [PRIVACY.md](PRIVACY.md).

## Develop

```
npm install
npm run dev            # Chrome with hot reload
npm run dev:firefox    # Firefox
npm run check          # type check, tests, and all builds
npm run release        # zip packages for Chrome, Firefox and Edge
```

Read [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before opening a pull request, and [CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute.

## Project layout

```
src/core         workspace, tab, session, search and import/export logic (no browser code)
src/browser      the browser adapter and a simulated browser for tests and the demo
src/storage      local persistence with serialized transactions
src/dashboard    the full page interface
src/popup        the compact popup
src/background   restore handling in the background worker
src/demo         sample data and the simulated browser bar
demo             landing page and demo entry points
```

## License

MIT. Built by Ali Akbar.
