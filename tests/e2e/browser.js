// Shared setup for the end-to-end tests.
//
// Launches Chrome or Firefox (via Puppeteer) with the unpacked extension from
// src/ installed. Requests to youtube.com are answered with saved pages from
// tests/e2e/pages/, and every other request is blocked, so the tests never
// touch the network. Each served page also gets youtube-stand-in.js, which
// fakes the bits of YouTube's own JavaScript that nah.js relies on.

const puppeteer = require("puppeteer");
const fs = require("node:fs");
const path = require("node:path");

const EXTENSION_PATH = path.join(__dirname, "../../src");
const PAGES_DIR = path.join(__dirname, "pages");
const STAND_IN_SCRIPT = fs.readFileSync(
    path.join(__dirname, "youtube-stand-in.js"),
    "utf8",
);

// Which browsers to run, e.g. E2E_BROWSERS=firefox (default: both).
const BROWSERS = (process.env.E2E_BROWSERS ?? "chrome,firefox")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

// E2E_HEADFUL=1 opens real windows and slows each action down so you can
// follow along. Headless is the default.
const HEADFUL = process.env.E2E_HEADFUL === "1";

// Firefox gives each extension a random internal UUID, used in its page
// addresses (moz-extension://<uuid>/). Pin it, so the options page has a
// known address. The key is the extension's ID from the manifest.
const FIREFOX_EXTENSION_UUID = "8f1f6c7e-0000-4000-8000-00000000ab01";
const GECKO_ID = JSON.parse(
    fs.readFileSync(path.join(EXTENSION_PATH, "manifest.json"), "utf8"),
).browser_specific_settings.gecko.id;

// Each launched browser's extension page base URL, for openOptionsPage().
const extensionBaseUrls = new WeakMap();

// userDataDir: a browser profile to reuse, e.g. a signed-in one for the live
// tests. Omit it for a fresh, throwaway profile.
async function launchWithExtension(browserName, { userDataDir } = {}) {
    const browser = await puppeteer.launch({
        browser: browserName,
        userDataDir,
        headless: !HEADFUL,
        slowMo: HEADFUL ? 100 : 0,
        // Both are needed for installExtension() in Chrome.
        enableExtensions: true,
        pipe: true,
        // Mute audio (the live tests open a real, autoplaying watch page).
        args: browserName === "chrome" ? ["--mute-audio"] : [],
        extraPrefsFirefox: {
            "media.volume_scale": "0.0",
            "extensions.webextensions.uuids": JSON.stringify({
                [GECKO_ID]: FIREFOX_EXTENSION_UUID,
            }),
        },
        // Firefox's automation refuses to open moz-extension:// pages (such
        // as the options page) unless this is set.
        env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
    });
    const extension = await browser.installExtension(EXTENSION_PATH);
    extensionBaseUrls.set(
        browser,
        browserName === "chrome"
            ? `chrome-extension://${extension.id}`
            : `moz-extension://${FIREFOX_EXTENSION_UUID}`,
    );
    return browser;
}

// Opens the extension's options page (src/options.html) in a new tab, once
// it has loaded the saved settings into its fields.
async function openOptionsPage(browser) {
    const page = await browser.newPage();
    // Not awaited: in Firefox the navigation moves the tab to the extension's
    // process and reports "Frame detached", though the page loads fine.
    page.goto(`${extensionBaseUrls.get(browser)}/options.html`).catch(() => {});
    // Firefox swaps the tab's page mid-navigation, which can break a wait
    // that started too early, so retry until the page is there.
    const deadline = Date.now() + 10_000;
    for (;;) {
        try {
            await page.waitForSelector("#save", { timeout: 2000 });
            break;
        } catch (err) {
            if (Date.now() > deadline) throw err;
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
    }
    // The Save button comes before <script src="options.js"> in the page, so
    // wait for the whole page, or Save may be clicked before options.js has
    // attached its click handler.
    await page.waitForFunction(() => document.readyState === "complete", {
        timeout: 5000,
    });
    // options.js reads each setting with storage.sync.get() on load. A get
    // of our own resolves after those, so the fields are filled in by then.
    await page.evaluate(() => {
        const api = typeof browser !== "undefined" ? browser : chrome;
        return new Promise((resolve) => api.storage.sync.get(null, resolve));
    });
    return page;
}

// Opens a new tab that serves saved pages for youtube.com paths, e.g.
//   const page = await openYouTubeTab(browser, { "/": "blank.html" });
//   await page.goto("https://www.youtube.com/");
async function openYouTubeTab(browser, routes) {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (request) => {
        const url = new URL(request.url());
        const file = url.hostname === "www.youtube.com" && routes[url.pathname];
        if (!file) return request.abort();
        const html = fs.readFileSync(path.join(PAGES_DIR, file), "utf8");
        return request.respond({
            status: 200,
            contentType: "text/html; charset=utf-8",
            // A function, so "$" in the script isn't treated as a pattern.
            body: html.replace(
                "</body>",
                () => `<script>${STAND_IN_SCRIPT}</script></body>`,
            ),
        });
    });
    return page;
}

// What buttonsPerTile reports for a button showing its default icon instead
// of a text label.
const ICON = "<icon>";

// For each element nah.js adds buttons to on the homepage, the labels of the 👎
// (btn-top) and ❌ (btn-bottom) buttons it contains: their text, or ICON.
function buttonsPerTile(page) {
    return page.evaluate((icon) => {
        const label = (b) =>
            b.textContent || (b.querySelector("svg") ? icon : "");
        return [
            ...document.querySelectorAll("yt-lockup-metadata-view-model"),
        ].map((target) => ({
            top: [...target.querySelectorAll(".nah-btn.btn-top")].map(label),
            bottom: [...target.querySelectorAll(".nah-btn.btn-bottom")].map(
                label,
            ),
        }));
    }, ICON);
}

module.exports = {
    BROWSERS,
    launchWithExtension,
    openYouTubeTab,
    openOptionsPage,
    buttonsPerTile,
    ICON,
};
