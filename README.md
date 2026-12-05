# Spoiler Free Nugs

This script hides song titles, set lengths, and the queue on [play.nugs.net](https://play.nugs.net) until you ask for them.

The script is `spoiler-free-nugs.user.js`.

Yes, this was written using AI. What are we, farmers?!

## Install

You need [Tampermonkey](https://www.tampermonkey.net/). (On Safari, Tampermonkey is an App Store app. It might work in UserScripts too.)

Open [spoiler-free-nugs.user.js](https://raw.githubusercontent.com/alwilkes/spoiler-free-nugs/main/spoiler-free-nugs.user.js). Tampermonkey will ask to install the script.

On Chrome, turn on Developer mode at chrome://extensions so Tampermonkey can run it.

Then open a show on play.nugs.net. Tampermonkey will check that same file for a newer version.

## On a show page

On a show page, titles will read Track 1, Track 2, and so on. The script hides lengths, the "4 songs, 21 min" lines, the scrubber, notes, and reviews. Elapsed time will still display in the middle of the player.

Library, search, and browse pages will stay readable. The player bar at the bottom of those pages will stay masked.

A **Reveal spoilers** button sits next to Play. Click that button again to hide the titles. The browser will remember your choice.

If a show page doesn't match the pages this script knows how to mask (i.e, if Nugs pushes an update), the script will cover the page to avoid spoilers. **Turn mask off** is the only button on that cover. After you turn the mask off, **Turn mask on** appears on the page. Option-Shift-P previews the cover. Esc closes the preview.

The script stores its settings in `localStorage` on play.nugs.net: whether spoilers are hidden, whether the mask is on, and whether you are previewing the cover.

## Development

```bash
npm install
npx playwright test
```

Node 18 or newer is required. The tests inject the userscript into local fixture pages.
