// browser compatibility
const storage =
    typeof browser !== "undefined" ? browser.storage : chrome.storage;

document.getElementById("save").addEventListener("click", () => {
    const fontSize = document.getElementById("font-size").value;
    const isDebuggingEnabled = document.getElementById("debug-mode").checked;
    // The toggles say "Show", but the saved settings say "hide", as they did
    // in older versions, so existing preferences carry over.
    const shouldHideNahButton =
        !document.getElementById("show-nah-button").checked;
    const shouldHideChannelButton = !document.getElementById(
        "show-channel-button",
    ).checked;
    const nahButtonLabel = document.getElementById("nah-button-label").value;
    const channelButtonLabel = document.getElementById(
        "channel-button-label",
    ).value;

    // Save the checkbox value in storage
    storage.sync.set(
        {
            fontSize,
            isDebuggingEnabled,
            shouldHideNahButton,
            shouldHideChannelButton,
            nahButtonLabel,
            channelButtonLabel,
        },
        () => {
            document.getElementById("status").innerHTML = "Settings saved!";
            setTimeout(() => {
                document.getElementById("status").innerHTML = "";
            }, 5000);
        },
    );
});

document.addEventListener("DOMContentLoaded", () => {
    storage.sync.get("fontSize", (data) => {
        document.getElementById("font-size").value = data.fontSize || "";
    });

    storage.sync.get("isDebuggingEnabled", (data) => {
        document.getElementById("debug-mode").checked =
            data.isDebuggingEnabled || false;
    });

    storage.sync.get("shouldHideNahButton", (data) => {
        document.getElementById("show-nah-button").checked =
            !data.shouldHideNahButton;
    });

    storage.sync.get("shouldHideChannelButton", (data) => {
        document.getElementById("show-channel-button").checked =
            !data.shouldHideChannelButton;
    });

    storage.sync.get("nahButtonLabel", (data) => {
        document.getElementById("nah-button-label").value =
            data.nahButtonLabel === "👎" ? "" : data.nahButtonLabel || "";
    });

    storage.sync.get("channelButtonLabel", (data) => {
        document.getElementById("channel-button-label").value =
            data.channelButtonLabel === "❌"
                ? ""
                : data.channelButtonLabel || "";
    });
});
