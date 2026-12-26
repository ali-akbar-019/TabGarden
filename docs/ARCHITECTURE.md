# Architecture

TabGarden is a WebExtension built with WXT, React and TypeScript.

```
            popup  ─────────────┐                   dashboard
              │ sendMessage     │ read/write            │ read/write
              ▼                 ▼                       ▼
        background worker ──► StorageManager ◄───── Garden / core functions
              │                 │                       │
              ▼                 ▼                       ▼
        BrowserAdapter     KeyValueArea          BrowserAdapter
   (WebExtensionAdapter)  (browser.storage.local  (WebExtensionAdapter, or
                           or memory)              FakeBrowserAdapter in tests and demo)
```

## Layers

**Core (`src/core`).** Plain functions that take a `Database` and change it: `workspace-manager`, `tab-manager` (including collections), `session-manager` (snapshots and restore planning), `search-engine` and `import-export`. They contain no browser or React code. Errors that are safe to show are thrown as `CoreError`.

**Garden (`src/core/garden.ts`).** The only place that combines storage and the browser: saving current tabs, snapshots, building restore plans, running them, and opening a saved tab.

**Storage (`src/storage`).** `StorageManager` loads the whole database from a `KeyValueArea` and applies every change through `transaction()`. Transactions run one at a time, work on a copy, and only write the keys that changed. If the write fails a `StorageError` is thrown, so the interface never reports a save that did not happen. Corrupt values fall back to defaults instead of crashing.

**Browser adapter (`src/browser`).** `BrowserAdapter` is the interface for everything TabGarden needs from the browser: reading tabs, opening tabs and windows, focusing, and opening the full view. `WebExtensionAdapter` implements it with `browser.*`. `FakeBrowserAdapter` is an in memory browser used by tests and the demo.

**Interface (`src/dashboard`, `src/popup`, `src/ui`).** React components share an `AppProvider` that holds the loaded database, the live tabs of the current window, and helpers (`mutate`, `attempt`) that run changes, reload, and show errors as messages.

**Background (`src/background`).** Runs restores for the popup. The request is validated, the plan is rebuilt from saved data, and results come back as a response. The worker keeps no state between messages, so suspension and restart are harmless.

## Data model

Defined in `src/types/models.ts`.

- `Workspace`: id, name, description, color, icon, created, updated, last used, archived state
- `SavedTab`: workspace, optional collection, url, title, favicon url, position, pinned, created, last opened
- `SessionSnapshot`: optional workspace, name, created, active tab index, tabs
- `TabCollection`: workspace, name, position
- `Settings`: restore behavior, large session threshold, snapshot retention

Tab positions are ordered per group, meaning the tabs that share a workspace and a collection (or the workspace root).

Storage keys are prefixed with `tg:` and hold one array per collection of records, plus a small `meta` record with the schema version.

## Safety rules enforced in code

- Restore never closes tabs and skips tabs that are already open unless asked otherwise.
- Large restores need explicit confirmation, both in the interface and again in the background handler.
- Deleting a workspace removes only TabGarden data, and the dialog lists what will go.
- Snapshot retention defaults to keeping everything. Pruning only happens with a limit the user sets.
- Imports never overwrite existing workspaces unless the user chooses Replace for that workspace.
- Only `http` and `https` addresses are saved and reopened.

## Demo

`demo/` is a small Vite site. `demo.html` renders the same `DashboardApp` with a `StorageManager` on memory storage and a `FakeBrowserAdapter`, plus a `DemoBar` for the simulated browser and the reset action. It shares no storage with the real extension.
