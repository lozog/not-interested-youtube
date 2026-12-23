(function () {
    // Only run on main YouTube pages, not in iframes or sandboxed contexts
    if (
        window !== window.top ||
        window.location.href === "about:blank" ||
        !window.location.hostname.includes("youtube.com") ||
        document.documentElement.hasAttribute("sandbox")
    ) {
        return;
    }

    function clickButton(button) {
        if (!button || !button.isConnected) {
            logger("no target");
            return;
        }

        button.click();
    }

    const pageLang = document.documentElement.lang;

    logger({ pageLang });

    function isChannelPage() {
        const p = window.location.pathname;
        return (
            p.startsWith("/@") ||
            p.startsWith("/channel/") ||
            p.startsWith("/c/")
        );
    }

    function getActiveLabels() {
        if (window.location.pathname === "/feed/subscriptions")
            return SUBSCRIPTION_LABELS;
        return LABELS;
    }

    // goes up each time a setting changes, so a scan that read the old
    // settings knows not to add buttons
    let settingsVersion = 0;

    function scan() {
        if (isChannelPage()) return;

        // subscriptions
        addNahBtns("ytd-rich-grid-media #details");

        // homepage, recommended videos
        addNahBtns("yt-lockup-metadata-view-model");

        // not sure if this is needed anymore
        addNahBtns("ytd-compact-video-renderer #dismissible .details");
    }

    // keep running so when new videos appear, ie. on page scroll, we add button to them as well
    setInterval(scan, 2000);

    // when a setting changes, replace the buttons already on the page
    (typeof browser !== "undefined"
        ? browser.storage
        : chrome.storage
    ).onChanged.addListener((changes, area) => {
        if (area !== "sync") return;
        settingsVersion++;
        document
            .querySelectorAll(".nah-actions")
            .forEach((actions) => actions.remove());
        scan();
    });

    const styleEl = document.createElement("style");
    styleEl.textContent = `
        .nah-actions {
            display: flex;
            gap: 4px;
            margin-top: 4px;
        }
        .nah-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 4px;
            background: none;
            border: none;
            border-radius: 999px;
            cursor: pointer;
            font-size: 16px;
            color: var(--yt-spec-text-secondary, #888);
        }
        .nah-btn:hover {
            color: var(--yt-spec-text-primary, currentColor);
            background: rgba(128, 128, 128, 0.2);
        }
        .nah-btn svg {
            width: 1em;
            height: 1em;
        }

        .hide-popup {
            opacity: 0;
            display: none;
        }
    `;
    document.head.appendChild(styleEl);

    function getFromStorage(key) {
        return new Promise((resolve, reject) => {
            // Check if chrome extension context is still valid
            if (!chrome || !chrome.runtime || !chrome.runtime.id) {
                console.error(
                    "Extension context invalidated - please refresh page",
                );
                resolve(false); // Return default value
                return;
            }

            // browser compatibility
            (typeof browser !== "undefined"
                ? browser.storage
                : chrome.storage
            ).sync.get(key, (result) => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve(result[key]);
                }
            });
        });
    }

    async function logger(...data) {
        const isDebuggingEnabled = await getFromStorage("isDebuggingEnabled");
        if (isDebuggingEnabled) {
            console.log("nah.js -", ...data);
        }
    }

    function createIcon(actionType) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const attributes = {
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "aria-hidden": "true",
        };
        for (const [name, value] of Object.entries(attributes)) {
            svg.setAttribute(name, value);
        }
        for (const d of ICON_PATHS[actionType]) {
            const path = document.createElementNS(ns, "path");
            path.setAttribute("d", d);
            svg.appendChild(path);
        }
        return svg;
    }

    async function addNahBtns(videoBoxSelector) {
        const startVersion = settingsVersion;
        const nahButtonLabel = (await getFromStorage("nahButtonLabel")) || "👎";
        const nahButton = {
            onClick: actionNah("nah"),
            cssClass: "btn-top",
            textContent: nahButtonLabel,
            title: "Not interested",
            icon: "nah",
        };
        const channelButtonLabel =
            (await getFromStorage("channelButtonLabel")) || "❌";
        const channelButton = {
            onClick: actionNah("channel"),
            cssClass: "btn-bottom",
            textContent: channelButtonLabel,
            title: "Don't recommend channel",
            icon: "channel",
        };
        const btnsToAdd = [];
        const shouldHideNahButtonUserPreference = await getFromStorage(
            "shouldHideNahButton",
        );
        const shouldHideChannelButtonUserPreference = await getFromStorage(
            "shouldHideChannelButton",
        );
        if (!shouldHideNahButtonUserPreference) {
            btnsToAdd.push(nahButton);
        }
        const isSubscriptionsPage =
            window.location.pathname === "/feed/subscriptions";
        if (!shouldHideChannelButtonUserPreference && !isSubscriptionsPage) {
            btnsToAdd.push(channelButton);
        }

        const fontSizeStorage = await getFromStorage("fontSize");
        const fontSize = fontSizeStorage ? `${fontSizeStorage}px` : null;

        // a setting changed while we were reading them: a newer scan is running
        if (startVersion !== settingsVersion) return;

        try {
            for (const btnToAdd of btnsToAdd) {
                document
                    .querySelectorAll(videoBoxSelector)
                    .forEach((vidBox) => {
                        if (
                            vidBox.querySelector(
                                `button.${btnToAdd.cssClass}`,
                            ) != null
                        )
                            return; // if this vidBox has buttons already, can return early

                        if (btnToAdd.cssClass === "btn-bottom") {
                            const lockup = vidBox.closest(
                                "yt-lockup-view-model",
                            );
                            // Mix/Radio playlists always have an RD-prefixed playlist ID
                            // stamped as a content-id-RD* class on the lockup host element.
                            // Regular playlists use PL* and other prefixes, never RD.
                            const isMix =
                                lockup?.querySelector(
                                    '[class*="content-id-RD"]',
                                ) != null;
                            if (isMix) return;
                        }

                        let actions = vidBox.querySelector(".nah-actions");
                        if (!actions) {
                            actions = document.createElement("div");
                            actions.classList.add("nah-actions");
                            // put the row in the card's text column so the card grows to fit it
                            const textColumn = vidBox.querySelector(
                                ".ytLockupMetadataViewModelTextContainer, #meta",
                            );
                            (textColumn || vidBox).appendChild(actions);
                        }

                        const button = document.createElement("button");
                        button.classList.add("nah-btn");
                        button.classList.add(btnToAdd.cssClass);
                        // the emoji defaults stand for the icons
                        if (["👎", "❌"].includes(btnToAdd.textContent)) {
                            button.appendChild(createIcon(btnToAdd.icon));
                        } else {
                            button.textContent = btnToAdd.textContent;
                        }
                        // pass the tile itself: a class on YouTube's element
                        // could be wiped when YouTube re-renders it
                        button.onclick = (event) =>
                            btnToAdd.onClick(event, vidBox);
                        button.title = btnToAdd.title;
                        if (fontSize) button.style.fontSize = fontSize;
                        actions.appendChild(button);
                    });
            }
        } catch (err) {
            console.error(err);
        }
    }

    function isMatchingButton(actionType, candidateLabel, labels) {
        const langLabels = labels[pageLang] ?? labels[pageLang.split("-")[0]];
        return !!(
            langLabels?.[actionType] &&
            langLabels[actionType].toLowerCase() ===
                candidateLabel.toLowerCase()
        );
    }

    function actionNah(actionType) {
        return async (event, card) => {
            event.preventDefault();
            // Don't stop propagation - it breaks YouTube's event handling

            const menuButtonSelectors = [
                // subscriptions page
                "#menu #button yt-icon",

                // homepage, recommended videos
                ".ytLockupMetadataViewModelMenuButton button",
            ];
            const menuButton = card.querySelector(
                menuButtonSelectors.join(","),
            );

            if (!menuButton) {
                logger("Could not find menu button");
                return;
            }

            const popupWrapper = document.querySelector("ytd-popup-container");
            logger("popupWrapper", popupWrapper);

            const MAX_RETRIES = 10;
            const INITIAL_DELAY_MS = 20;
            const BACKOFF_BASE_MS = 20;

            const tryFindAndClick = async (attempt) => {
                // when navigating between pages, a new copy of the virtual list is added to popupWrapper children
                // we want the most recent (i.e. last in the list)
                const popupWrapperInner = popupWrapper.querySelector(
                    "tp-yt-iron-dropdown:last-of-type",
                );
                const popupSelectors = [
                    // subscriptions
                    "ytd-menu-popup-renderer #items",

                    // homepage, recommended videos
                    "yt-list-view-model",
                ];
                const popupNode = popupWrapperInner?.querySelector(
                    popupSelectors.join(","),
                );

                logger(`Attempt ${attempt + 1}`, "popupNode", popupNode);

                if (!popupNode) {
                    logger(
                        `Attempt ${attempt + 1} - Could not find popup menu in DOM`,
                    );
                    return false;
                }

                let foundChild = null;
                const popupMenuChildren = Array.from(popupNode.children);

                logger("Scanning through popupMenuChildren:");
                for (let i = popupMenuChildren.length - 1; i >= 0; i--) {
                    const childNode = popupMenuChildren[i];
                    logger(i, childNode.outerHTML);
                    const candidateLabel = childNode.textContent.trim();

                    logger("candidate label:", candidateLabel);

                    const isCandidateCorrectButton = isMatchingButton(
                        actionType,
                        candidateLabel,
                        getActiveLabels(),
                    );
                    if (isCandidateCorrectButton) {
                        logger(`found popupMenuChildren button at index ${i}`);
                        foundChild = childNode;
                        break;
                    }
                }

                if (!foundChild) {
                    logger("Could not find button in popupMenuChildren");
                    return false;
                }

                // Prefer a button[role="menuitem"] inside the child (yt-list-view-model style);
                // fall back to the child itself (ytd-menu-service-item-renderer style).
                const notInterestedBtn =
                    foundChild.querySelector('button[role="menuitem"]') ??
                    foundChild;
                logger("notInterestedBtn", notInterestedBtn);

                if (notInterestedBtn) {
                    logger("clicking", notInterestedBtn.textContent.trim());
                    clickButton(notInterestedBtn);

                    // the page may have no preview element
                    const videoPreview =
                        document.querySelector("ytd-video-preview");
                    if (videoPreview) videoPreview.hidden = true;
                    return true;
                } else {
                    logger("could not find notInterestedBtn");
                    return false;
                }
            };

            // prevent popup from appearing when custom button is pressed.
            // Hidden only once the menu button is found, and inside the try,
            // so the finally always shows popups again.
            popupWrapper.classList.add("hide-popup");
            try {
                logger("actionNah pressing button");
                clickButton(menuButton);

                for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
                    const delay =
                        attempt === 0
                            ? INITIAL_DELAY_MS
                            : BACKOFF_BASE_MS * Math.pow(2, attempt);
                    await new Promise((r) => setTimeout(r, delay));
                    if (await tryFindAndClick(attempt)) break;
                }
            } finally {
                logger("removing hide class from popup wrapper");
                popupWrapper.classList.remove("hide-popup");
            }

            return false;
        };
    }
})();
