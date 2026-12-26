# Privacy

TabGarden is local first. This document says exactly what it does with your data.

## What is stored

For each workspace you create: its name, description, color and icon, dates, the saved tabs (address, title, website icon address, order, pinned state), collections, and session snapshots. Your settings are stored too.

## Where it is stored

In your browser's local extension storage on your own device. TabGarden has no server and makes no network requests of its own. It does not use analytics, advertising trackers or crash reporting.

Website icons are loaded by your browser from the sites the saved tabs belong to, the same way a bookmark list would show them.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `tabs` | Read the title and address of the tabs in your window so you can save them, and open saved tabs. TabGarden never reads page contents. |
| `storage` | Keep your workspaces on your device. |
| `tabGroups` (optional) | Declared as optional and not requested or used in this version. |

TabGarden does not request browsing history, access to website data, or host permissions.

## What it never does

- Collect or upload browsing data
- Read the contents of pages
- Close your tabs without asking
- Open large numbers of tabs without your approval

## Your control

- Export all workspaces as a JSON file from Settings
- Delete all stored data from Settings, or remove the extension
- Delete individual workspaces, tabs and snapshots, each after confirmation

If this ever changes, for example with an optional sync feature, it will be opt in and documented here first.
