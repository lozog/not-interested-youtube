// Settings: saved through the real options page (src/options.html), then
// checked on a captured YouTube homepage opened afterwards.

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const {
    BROWSERS,
    launchWithExtension,
    openYouTubeTab,
    openOptionsPage,
    buttonsPerTile,
    ICON,
} = require("./browser");

// The options page fields, with the values a fresh install shows.
const DEFAULTS = {
    "#font-size": "",
    "#hide-nah-button": false,
    "#hide-channel-button": false,
    "#nah-button-label": "",
    "#channel-button-label": "",
};

// Fills in the options page (defaults plus `changes`) and clicks Save.
async function saveSettings(browser, changes) {
    const options = await openOptionsPage(browser);
    try {
        const values = { ...DEFAULTS, ...changes };
        await options.evaluate((values) => {
            for (const [selector, value] of Object.entries(values)) {
                const input = document.querySelector(selector);
                if (typeof value === "boolean") input.checked = value;
                else input.value = value;
            }
        }, values);
        // Clicked through the DOM: where the button sits on screen isn't
        // what these tests check.
        await options.$eval("#save", (button) => button.click());
        try {
            await options.waitForFunction(
                () =>
                    document.getElementById("status").textContent ===
                    "Settings saved!",
                { timeout: 5000 },
            );
        } catch (err) {
            // Say what state the page was in, to tell apart a click that
            // did nothing from a save that never finished.
            const state = await options.evaluate(async () => {
                const api = typeof browser !== "undefined" ? browser : chrome;
                return {
                    readyState: document.readyState,
                    status: document.getElementById("status").textContent,
                    storage: await new Promise((resolve) =>
                        api.storage.sync.get(null, resolve),
                    ),
                };
            });
            throw new Error(
                `Options page never showed "Settings saved!": ${JSON.stringify(state)}`,
                { cause: err },
            );
        }
    } finally {
        await options.close();
    }
}

// Opens the captured homepage and waits for nah.js to add its buttons.
async function openHomepage(browser) {
    const page = await openYouTubeTab(browser, {
        "/": "youtube-home-en.html",
    });
    await page.goto("https://www.youtube.com/");
    await page.waitForSelector(".nah-btn", { timeout: 5000 });
    return page;
}

for (const browserName of BROWSERS) {
    describe(`${browserName}: settings`, () => {
        let browser;
        before(async () => {
            browser = await launchWithExtension(browserName);
        });
        after(async () => {
            await browser?.close();
        });

        test("hiding 👎 leaves only ❌", async () => {
            await saveSettings(browser, { "#hide-nah-button": true });
            const page = await openHomepage(browser);
            for (const [i, tile] of (await buttonsPerTile(page)).entries()) {
                assert.deepEqual(
                    tile,
                    { top: [], bottom: [ICON] },
                    `tile ${i}`,
                );
            }
            await page.close();
        });

        test("hiding ❌ leaves only 👎", async () => {
            await saveSettings(browser, { "#hide-channel-button": true });
            const page = await openHomepage(browser);
            for (const [i, tile] of (await buttonsPerTile(page)).entries()) {
                assert.deepEqual(
                    tile,
                    { top: [ICON], bottom: [] },
                    `tile ${i}`,
                );
            }
            await page.close();
        });

        test("custom labels replace 👎 and ❌", async () => {
            await saveSettings(browser, {
                "#nah-button-label": "nah",
                "#channel-button-label": "no channel",
            });
            const page = await openHomepage(browser);
            for (const [i, tile] of (await buttonsPerTile(page)).entries()) {
                assert.deepEqual(
                    tile,
                    { top: ["nah"], bottom: ["no channel"] },
                    `tile ${i}`,
                );
            }
            await page.close();
        });

        test("labels saved as 👎 and ❌ by older versions show the icons", async () => {
            // Older versions filled the label fields with 👎 and ❌, so they
            // were saved along with the other settings.
            await saveSettings(browser, {
                "#nah-button-label": "👎",
                "#channel-button-label": "❌",
            });
            const page = await openHomepage(browser);
            for (const [i, tile] of (await buttonsPerTile(page)).entries()) {
                assert.deepEqual(
                    tile,
                    { top: [ICON], bottom: [ICON] },
                    `tile ${i}`,
                );
            }
            await page.close();

            const options = await openOptionsPage(browser);
            const shown = await options.evaluate(() => [
                document.getElementById("nah-button-label").value,
                document.getElementById("channel-button-label").value,
            ]);
            await options.close();
            assert.deepEqual(shown, ["", ""]);
        });

        test("button size sets the font size", async () => {
            await saveSettings(browser, { "#font-size": "24" });
            const page = await openHomepage(browser);
            const sizes = await page.$$eval(".nah-btn", (buttons) => [
                ...new Set(buttons.map((b) => b.style.fontSize)),
            ]);
            assert.deepEqual(sizes, ["24px"]);
            await page.close();
        });

        test("the options page shows the saved settings again", async () => {
            const saved = {
                "#font-size": "18",
                "#hide-nah-button": true,
                "#hide-channel-button": false,
                "#nah-button-label": "N",
                "#channel-button-label": "C",
            };
            await saveSettings(browser, saved);
            const options = await openOptionsPage(browser);
            const shown = await options.evaluate((selectors) => {
                const result = {};
                for (const selector of selectors) {
                    const input = document.querySelector(selector);
                    result[selector] =
                        input.type === "checkbox" ? input.checked : input.value;
                }
                return result;
            }, Object.keys(saved));
            await options.close();
            assert.deepEqual(shown, saved);
        });
    });
}
