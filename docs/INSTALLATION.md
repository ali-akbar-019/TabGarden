# Installation

TabGarden is not on the browser stores yet. Install it from a release package or build it yourself.

## From a release package

Download the zip for your browser from the repository's Releases page.

### Chrome

1. Unzip `tabgarden-<version>-chrome.zip` into a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder.
4. Pin TabGarden from the puzzle piece menu so the popup is one click away.

### Microsoft Edge

1. Unzip `tabgarden-<version>-edge.zip` into a folder you will keep.
2. Open `edge://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and select the `manifest.json` inside the unzipped Firefox package (or the zip itself).
3. Temporary add-ons are removed when Firefox restarts. For permanent installation the package must be signed through Mozilla Add-ons, which is planned for a later release.

## Build it yourself

```
npm install
npm run build            # .output/chrome-mv3
npm run build:edge       # .output/edge-mv3
npm run build:firefox    # .output/firefox-mv2
```

Then load the folder in `.output/` as described above.

## First use

1. Click the TabGarden icon. Name your first workspace and choose **Create workspace and save tabs**, or open the full view for more options.
2. Open the full view any time from the popup to organize, search and manage snapshots.
