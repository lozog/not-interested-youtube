// Layout check for the live tests, which load YouTube's real CSS (the saved
// pages in tests/e2e/pages/ have none, so test:e2e can't check this).

// Every tile nah.js adds buttons to sits in one of these, on the homepage and
// in the watch page sidebar.
const TILE_SELECTOR = "yt-lockup-view-model";

// Allowed overhang in px, for subpixel rounding.
const TOLERANCE_PX = 1;

// Lists every 👎/❌ button that isn't drawn fully inside its own tile, for
// example one that overlaps the tile below. Returns [] when all fit, and
// throws if there are no visible buttons to check.
async function buttonsOutsideTheirTile(page) {
    const { checked, problems } = await page.evaluate(
        (tileSelector, tolerance) => {
            const problems = [];
            let checked = 0;
            for (const button of document.querySelectorAll(".nah-btn")) {
                const tile = button.closest(tileSelector);
                const tileRect = tile?.getBoundingClientRect();
                // Tiles YouTube has hidden (e.g. filtered out) have no box.
                if (!tileRect || tileRect.height === 0) continue;
                checked++;

                const rect = button.getBoundingClientRect();
                const fits =
                    rect.width > 0 &&
                    rect.height > 0 &&
                    rect.left >= tileRect.left - tolerance &&
                    rect.right <= tileRect.right + tolerance &&
                    rect.top >= tileRect.top - tolerance &&
                    rect.bottom <= tileRect.bottom + tolerance;
                if (!fits) {
                    const box = (r) =>
                        [r.left, r.top, r.right, r.bottom]
                            .map(Math.round)
                            .join(",");
                    problems.push(
                        `${button.title}: button ${box(rect)} outside tile ${box(tileRect)} ("${tile.querySelector("h3")?.textContent.trim() ?? ""}")`,
                    );
                }
            }
            return { checked, problems };
        },
        TILE_SELECTOR,
        TOLERANCE_PX,
    );
    if (checked === 0) throw new Error("no visible 👎/❌ buttons to check");
    return problems;
}

module.exports = { buttonsOutsideTheirTile };
