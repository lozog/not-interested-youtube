// browser compatibility
const api = typeof browser !== "undefined" ? browser : chrome;

// Each field on the page: the setting it's saved as, and how to convert
// between the two (`read` gives the value to save, `show` fills in the field).
const text = {
    read: (input) => input.value,
    show: (input, value) => (input.value = value || ""),
};
// Older versions saved the icons' emoji as the default labels.
const label = (emoji) => ({
    read: text.read,
    show: (input, value) => text.show(input, value === emoji ? "" : value),
});
const toggle = {
    read: (input) => input.checked,
    show: (input, value) => (input.checked = !!value),
};
// The toggle says "Show", but the saved setting says "hide", as it did in
// older versions, so existing preferences carry over.
const invertedToggle = {
    read: (input) => !input.checked,
    show: (input, value) => (input.checked = !value),
};

const FIELDS = {
    "font-size": { key: "fontSize", ...text },
    "debug-mode": { key: "isDebuggingEnabled", ...toggle },
    "show-nah-button": { key: "shouldHideNahButton", ...invertedToggle },
    "show-channel-button": {
        key: "shouldHideChannelButton",
        ...invertedToggle,
    },
    "nah-button-label": { key: "nahButtonLabel", ...label("👎") },
    "channel-button-label": { key: "channelButtonLabel", ...label("❌") },
};

// Save each setting as soon as it changes. "input" rather than "change",
// which text fields only fire on losing focus: closing the popup while still
// typing would lose the change.
for (const [id, { key, read }] of Object.entries(FIELDS)) {
    const input = document.getElementById(id);
    input.addEventListener("input", () => {
        api.storage.sync.set({ [key]: read(input) }, () => {
            const error = api.runtime.lastError;
            document.getElementById("status").textContent = error
                ? `Couldn't save: ${error.message}`
                : "";
        });
    });
}

api.storage.sync.get(null, (settings) => {
    for (const [id, { key, show }] of Object.entries(FIELDS)) {
        show(document.getElementById(id), settings[key]);
    }
});
