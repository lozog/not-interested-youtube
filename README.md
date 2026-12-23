# **Nah - Youtube Not Interested Button**

Tell Youtube in one click this video or channel is not interesting.  
Forked from https://github.com/gurinderhans/not-interested

[Install for Firefox](https://addons.mozilla.org/en-US/firefox/addon/youtube-not-interested-button/)  
[Install for Chrome](https://chromewebstore.google.com/detail/nah/jlceoenebonplbmbdmpcmjipmnhbpema)

## **Before: 2 steps**

<img src="img/before.jpg" width=300 />

## **after: 1 step**

<img src="img/after.png" width=300 />

## Settings

Click the Nah button in your browser's toolbar to change the size of the buttons or hide either one. Changes save right away and show up on open YouTube tabs without a refresh.

If you don't see the Nah button, click the puzzle piece (Extensions) button in the toolbar. You can pin Nah to the toolbar from there.

## Manual Install

### Firefox

1. Zip the contents of the `src/` folder
1. Navigate to `about:debugging#/runtime/this-firefox`
1. Click `Load Temporary Add-on...` button
1. Select the `zip` file created in step 1

### Chrome

1. Navigate to chrome://extensions
1. Click Load unpacked button
1. Select src/ folder path


## Development

Requires Node.js 22 or later. Run `npm install` once: it installs the dev tools and downloads the test browsers (Chrome for Testing and Firefox) into `.cache/puppeteer/` in this repo, not your system.

### Running the extension

- `./debug.sh`: run the extension in Firefox with devtools open.
- `./build.sh <version>`: zip the extension into `dist/nah-<version>.zip`.

### Tests

`npm test` runs every offline check, stopping at the first failure. Run it before opening a PR: CI runs the same thing on every pull request.

| Command | What it checks |
| --- | --- |
| `npm run format:check` | Code is formatted with Prettier (`npm run format` fixes it). |
| `npm run lint` | `web-ext lint`, the add-on store's validator. Warnings fail. |
| `npm run test:unit` | The label tables in `constants.js` are complete. |
| `npm run test:packaging` | The zip from `build.sh` has every file the extension needs. |
| `npm run test:e2e` | Installs the extension in Chrome and Firefox and runs it against saved YouTube pages (`tests/e2e/pages/`), with no network. Covers buttons on the homepage and subscriptions feed, 👎/❌ clicking the right menu item (in English and Vietnamese), and the settings page. |

The end-to-end tests run headless. Add `-- --headful` to watch them in real browser windows, or `-- --browser chrome` (or `firefox`) to run one browser, for example `npm run test:e2e -- --headful --browser firefox`.

### Live tests against youtube.com

The saved pages can't tell you when YouTube changes its page. `npm run test:live` checks that against real youtube.com: that the buttons are added and drawn inside their tiles (with YouTube's real CSS, which the saved pages don't have), that the ⋮ menu has the labels the extension looks for, and that a real 👎 click removes the video. It isn't part of `npm test` or CI, because it needs the network and can be flaky. If it fails while `npm run test:e2e` passes, YouTube has probably changed.

- **Use a test account, not your own.** The signed-in tests click 👎 on a real homepage video on every run. They then click Undo, but if a run fails partway, the video can stay marked "Not interested".
- The first run opens each browser so you can sign in to the test account by hand, then quit the browser. The session is saved in `.cache/live-profile/` (gitignored, no password stored). Later runs reuse it and ask you to sign in again only when it expires. To sign in again on purpose: `npm run test:live -- --login`.
- It takes the same `--headful` and `--browser` flags.

### Saved YouTube pages

When YouTube changes its page, update the saved pages along with the fix:

1. In a test account, open the YouTube page (home, subscriptions or a watch page).
1. Paste `scripts/capture-page.js` into the browser console. It downloads the page with a few tiles and the ⋮ menu, with video titles, channels, links and IDs replaced by placeholders.
1. Commit the file to `tests/e2e/pages/` exactly as downloaded (Prettier is set to skip it), and add or update its entry in `CAPTURED_PAGES` in `tests/e2e/captured-pages.test.js`.

### Adding a language

Set YouTube's language to the one you're adding, then paste `scripts/scrape-labels.js` into the browser console. It prints the entry to add to `LABELS` in `src/constants.js`. Run it again on `/feed/subscriptions` for the `SUBSCRIPTION_LABELS` entry.

## Attributions

Icon made by Md Tanvirul Haque from www.flaticon.com

## License

MIT, see [LICENSE](LICENSE). The icons are from [Lucide](https://lucide.dev): ISC and MIT licenses, included in `src/constants.js`.
