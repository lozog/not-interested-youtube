// Button injection and clicks on captured YouTube pages (tests/e2e/pages/).
// Each entry in CAPTURED_PAGES is one capture, with the buttons every tile
// should get and the menu item each button should click.

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { setTimeout: sleep } = require("node:timers/promises");
const {
    BROWSERS,
    launchWithExtension,
    openYouTubeTab,
    buttonsPerTile,
    ICON,
} = require("./browser");

// nah.js scans for tiles every 2s (see the setInterval in nah.js).
const SCAN_INTERVAL_MS = 2000;

const NAH = { button: "👎", selector: ".nah-btn.btn-top" };
const CHANNEL = { button: "❌", selector: ".nah-btn.btn-bottom" };

const CAPTURED_PAGES = [
    {
        name: "homepage",
        path: "/",
        file: "youtube-home-en.html",
        tileButtons: { top: [ICON], bottom: [ICON] },
        clicks: [
            { ...NAH, menuItem: "Not interested" },
            { ...CHANNEL, menuItem: "Don't recommend channel" },
        ],
    },
    {
        // nah.js uses SUBSCRIPTION_LABELS here and adds no ❌: the
        // subscriptions menu has no "Don't recommend channel".
        name: "subscriptions",
        path: "/feed/subscriptions",
        file: "youtube-subscriptions-en.html",
        tileButtons: { top: [ICON], bottom: [] },
        clicks: [{ ...NAH, menuItem: "Hide" }],
    },
    {
        // nah.js picks labels by <html lang>, here "vi-VN".
        name: "homepage (Vietnamese)",
        path: "/",
        file: "youtube-home-vi-VN.html",
        tileButtons: { top: [ICON], bottom: [ICON] },
        clicks: [
            { ...NAH, menuItem: "Không quan tâm" },
            { ...CHANNEL, menuItem: "Không đề xuất kênh này" },
        ],
    },
];

// Opens a captured page at its youtube.com address.
async function openCapturedPage(browser, { path, file }) {
    const tab = await openYouTubeTab(browser, { [path]: file });
    await tab.goto(`https://www.youtube.com${path}`);
    return tab;
}

// Every captured page, in every browser.
const RUNS = BROWSERS.flatMap((browserName) =>
    CAPTURED_PAGES.map((captured) => [browserName, captured]),
);

for (const [browserName, captured] of RUNS) {
    describe(`${browserName}: ${captured.name}`, () => {
        let browser;
        let page;
        before(async () => {
            browser = await launchWithExtension(browserName);
            page = await openCapturedPage(browser, captured);
            await page.waitForSelector(".nah-btn", { timeout: 5000 });
        });
        after(async () => {
            await browser?.close();
        });

        const expected = [
            ...captured.tileButtons.top.map(() => NAH.button),
            ...captured.tileButtons.bottom.map(() => CHANNEL.button),
        ].join(" and ");

        test(`every tile gets ${expected}`, async () => {
            const tiles = await buttonsPerTile(page);
            assert.ok(tiles.length > 0, "no tiles found in the page");
            for (const [i, tile] of tiles.entries()) {
                assert.deepEqual(tile, captured.tileButtons, `tile ${i}`);
            }
        });

        test("re-scanning doesn't add duplicate buttons", async () => {
            await sleep(SCAN_INTERVAL_MS * 1.5);
            for (const [i, tile] of (await buttonsPerTile(page)).entries()) {
                assert.deepEqual(tile, captured.tileButtons, `tile ${i}`);
            }
        });

        for (const { button, selector, menuItem } of captured.clicks) {
            describe(`clicking ${button}`, () => {
                let tab;
                let standIn;
                before(async () => {
                    // A fresh tab, so clicking doesn't affect other tests.
                    tab = await openCapturedPage(browser, captured);
                    const nahButton = await tab.waitForSelector(selector, {
                        timeout: 5000,
                    });
                    // Click via the DOM rather than the mouse: captured pages
                    // have no YouTube CSS, so a button may be hidden or
                    // covered and a mouse click could miss it.
                    await nahButton.evaluate((el) => el.click());

                    // nah.js opens the ⋮ menu, waits for it, then clicks the
                    // item.
                    await tab.waitForFunction(
                        () => window.__standIn.clicks.length > 0,
                        { timeout: 5000 },
                    );
                    standIn = await tab.evaluate(() => window.__standIn);
                });
                after(async () => {
                    await tab?.close();
                });

                test(`opens the ⋮ menu and clicks '${menuItem}'`, () => {
                    assert.equal(standIn.menuOpens, 1);
                    assert.deepEqual(
                        standIn.clicks.map((click) => click.label),
                        [menuItem],
                    );
                });

                test("keeps the menu hidden while clicking it", () => {
                    assert.equal(standIn.clicks[0].popupHidden, true);
                });

                test("un-hides the popup container afterwards", async () => {
                    await tab.waitForFunction(
                        () =>
                            !document
                                .querySelector("ytd-popup-container")
                                .classList.contains("hide-popup"),
                        { timeout: 5000 },
                    );
                });
            });
        }

        test("a tile with no ⋮ button leaves popups visible", async () => {
            const tab = await openCapturedPage(browser, captured);
            try {
                const nahButton = await tab.waitForSelector(NAH.selector, {
                    timeout: 5000,
                });
                // As if YouTube changed its ⋮ button: remove every one that
                // nah.js's selectors (in actionNah) would find.
                await tab.evaluate(() => {
                    for (const el of document.querySelectorAll(
                        "#menu #button yt-icon, .ytLockupMetadataViewModelMenuButton button",
                    )) {
                        el.remove();
                    }
                });
                await nahButton.evaluate((el) => el.click());
                // Give the click handler time to finish.
                await sleep(500);
                const state = await tab.evaluate(() => ({
                    popupHidden: document
                        .querySelector("ytd-popup-container")
                        .classList.contains("hide-popup"),
                    menuOpens: window.__standIn.menuOpens,
                }));
                assert.deepEqual(state, { popupHidden: false, menuOpens: 0 });
            } finally {
                await tab.close();
            }
        });

        test("clicking works on a page with no video preview", async () => {
            const tab = await openCapturedPage(browser, captured);
            // Uncaught errors, including ones thrown in nah.js.
            const errors = [];
            tab.on("pageerror", (err) => errors.push(err.message ?? err));
            try {
                const nahButton = await tab.waitForSelector(NAH.selector, {
                    timeout: 5000,
                });
                // As if the page has no ytd-video-preview element.
                await tab.evaluate(() =>
                    document.querySelector("ytd-video-preview")?.remove(),
                );
                await nahButton.evaluate((el) => el.click());
                await tab.waitForFunction(
                    () => window.__standIn.clicks.length > 0,
                    { timeout: 5000 },
                );
                // Give the click handler time to finish.
                await sleep(500);
                assert.deepEqual(errors, []);
            } finally {
                await tab.close();
            }
        });
    });
}
