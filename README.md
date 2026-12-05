# Spoiler Free Nugs

A browser extension for [play.nugs.net](https://play.nugs.net). Song titles, set lengths, and the queue stay hidden until you ask to see them. Album art and the play controls stay usable.

This is a beta. Install it from the files in this repository. It is not in the Chrome Web Store.

## Install on Chrome

1. Download this repository as a ZIP (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the `extension` folder inside the unzipped download.

Pin Spoiler Free Nugs from the puzzle-piece menu if you want the toolbar icon visible.

To update, download a new ZIP, replace the old `extension` folder, and click **Reload** on `chrome://extensions`.

## Install on Firefox

1. Download and unzip the repository the same way.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on**.
4. Choose `extension/manifest.json`.

Firefox drops temporary add-ons when it quits, so you load the file again next time. Firefox 121 or newer is required.

## What you see

On a show page, titles read Track 1, Track 2, and so on. Durations, the “4 songs, 21 min” lines, the scrubber, show notes, and reviews are hidden. The elapsed time stays in the center of the player. The queue uses the same Track N labels.

Library, search, and browse stay readable. The player bar at the bottom stays masked on those pages too.

**Reveal spoilers**, next to Play, shows the real titles. Click it again to hide them. The toolbar icon does the same thing on every page, including the library.

If a show page does not match what the extension knows how to mask, the page is covered. **Turn off extension** is the only button. Turn it back on from the toolbar icon. The toolbar menu can also preview that screen. Esc closes the preview.

## Permissions

The extension reads `play.nugs.net` so it can hide those titles, and it stores three settings on your computer: whether spoilers are hidden, whether the extension is on, and whether the failure screen is being previewed. It does not use an account, and it does not send anything off your machine.

## Development

```bash
npm install
npx playwright test
```

Node 18 or newer. The tests load a temporary copy of `extension/` and add `localhost` only in that copy, so the folder you install does not have that permission.
