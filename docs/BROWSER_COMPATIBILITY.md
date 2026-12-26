# Browser compatibility

| Browser | Build | Manifest | Notes |
| --- | --- | --- | --- |
| Chrome | `.output/chrome-mv3` | 3 | Primary target |
| Microsoft Edge | `.output/edge-mv3` | 3 | Chromium based, same code as Chrome |
| Firefox | `.output/firefox-mv2` | 2 | Built with WXT defaults for Firefox |

## Testing status

The core logic, the dashboard and the popup are covered by automated tests that run against a simulated browser (`FakeBrowserAdapter`). The real browser integration, which is the `WebExtensionAdapter`, the background worker and drag and drop with a real mouse, should be checked by hand in each browser before a release. A checklist is in [DEVELOPMENT.md](DEVELOPMENT.md).

## Known differences and limitations

- **Popup lifetime.** Popups close when the browser focus moves. Restores are therefore run by the background worker. If the popup closes during a restore, the tabs still open, but failed tabs are not reported.
- **Firefox popups** do not close themselves after an action. TabGarden calls `window.close()` after opening the full view.
- **Tab groups.** `tabGroups` is declared as an optional permission and is not used yet. Firefox can print a warning about the unknown permission in older versions. It is safe to ignore.
- **Firefox Manifest 2.** The Firefox build uses a persistent background script model through WXT. Moving to Manifest 3 is possible and listed as future work.
- **Temporary add-ons in Firefox** are removed at restart until the extension is signed.
- **Browser internal pages** (`chrome:`, `edge:`, `about:`, extension pages) cannot be restored by an extension. TabGarden reports them and skips them when saving.
- **Favicons** come from the browser's own tab data. When a page has none, a neutral icon is shown.
- **Service worker suspension (Chrome, Edge).** The worker keeps no state in memory. Every request reads saved data again.
