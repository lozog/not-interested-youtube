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
    "#show-nah-button": true,
    "#show-channel-button": true,
    "#nah-button-label": "",
    "#channel-button-label": "",
};

// Fills in the options page (defaults plus `changes`), which saves each field
// as it changes.
async function saveSettings(browser, changes) {
    const options = await openOptionsPage(browser);
    try {
        await options.evaluate(
            async (values) => {
                for (const [selector, value] of Object.entries(values)) {
                    const input = document.querySelector(selector);
                    if (typeof value === "boolean") input.checked = value;
                    else input.value = value;
                    // Setting a value from a script doesn't fire this.
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                }
                // Resolves after the saves above, so they're done by then.
                const api = typeof browser !== "undefined" ? browser : chrome;
                await new Promise((resolve) =>
                    api.storage.sync.get(null, resolve),
                );
            },
            { ...DEFAULTS, ...changes },
        );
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
            await saveSettings(browser, { "#show-nah-button": false });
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
            await saveSettings(browser, { "#show-channel-button": false });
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

        test("changes show up on an open YouTube tab without a refresh", async () => {
            await saveSettings(browser, {});
            const page = await openHomepage(browser);
            const before = await buttonsPerTile(page);
            assert.deepEqual(before[0], { top: [ICON], bottom: [ICON] });

            await saveSettings(browser, {
                "#font-size": "24",
                "#show-channel-button": false,
                "#nah-button-label": "nah",
            });
            await page.waitForFunction(
                () => {
                    const buttons = [...document.querySelectorAll(".nah-btn")];
                    return (
                        buttons.length > 0 &&
                        buttons.every((b) => b.style.fontSize === "24px")
                    );
                },
                { timeout: 5000 },
            );
            const after = await buttonsPerTile(page);
            assert.equal(after.length, before.length);
            for (const [i, tile] of after.entries()) {
                assert.deepEqual(
                    tile,
                    { top: ["nah"], bottom: [] },
                    `tile ${i}`,
                );
            }
            await page.close();
        });

        test("flipping a toggle or typing saves right away", async () => {
            await saveSettings(browser, {});
            const options = await openOptionsPage(browser);
            await options.$eval("#show-nah-button", (input) => input.click());
            // Real key presses, with the field still focused at the end.
            await options.focus("#channel-button-label");
            await options.keyboard.type("no");
            const saved = await options.evaluate(() => {
                const api = typeof browser !== "undefined" ? browser : chrome;
                return new Promise((resolve) =>
                    api.storage.sync.get(null, resolve),
                );
            });
            await options.close();
            assert.equal(saved.shouldHideNahButton, true);
            assert.equal(saved.channelButtonLabel, "no");
        });

        test("the options page shows the saved settings again", async () => {
            const saved = {
                "#font-size": "18",
                "#show-nah-button": false,
                "#show-channel-button": true,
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
