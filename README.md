# Spoiler Free Nugs

This script hides song titles, set lengths, and the queue on [play.nugs.net](https://play.nugs.net) until you ask for them. Album art and the play controls stay usable.

The script is `spoiler-free-nugs.user.js`. This is a beta.

## Install

You need [Tampermonkey](https://www.tampermonkey.net/). On Safari, Tampermonkey is the App Store app. Chrome, Firefox, and Safari all run this same file.

1. Download this repo (Code → Download ZIP) and unzip it.
2. In Tampermonkey, create a new script, paste in `spoiler-free-nugs.user.js`, and save.

Then open a show on play.nugs.net. When you want a newer copy, paste the new file over the old script, or use Tampermonkey's update check. The check reads this file on `main`:

https://raw.githubusercontent.com/alwilkes/spoiler-free-nugs/main/spoiler-free-nugs.user.js

## On a show

On a show page, titles read Track 1, Track 2, and so on. The script hides lengths, the "4 songs, 21 min" lines, the scrubber, notes, and reviews. Elapsed time stays in the middle of the player. The queue uses Track N labels too.

Library, search, and browse pages stay readable. The player bar at the bottom of those pages stays masked.

**Reveal spoilers** sits next to Play. Click that button again to hide the titles. The browser remembers that choice, and other tabs on play.nugs.net follow it.

If a show page doesn't match the pages this script knows how to mask, the script covers the page. **Turn mask off** is the only button on that cover. After you turn the mask off, **Turn mask on** appears on the page. Option-Shift-P previews the cover. Esc closes the preview.

The script stores its settings in `localStorage` on play.nugs.net: whether spoilers are hidden, whether the mask is on, and whether you are previewing the cover. Those settings stay on your computer.

## Development

```bash
npm install
npx playwright test
```

Node 18 or newer is required. The tests inject the userscript into local fixture pages.
