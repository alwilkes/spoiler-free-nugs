/**
 * Spoiler Free Nugs — background service worker
 * Global spoiler preference (default ON) + toolbar title sync.
 */

const STORAGE_KEY = "spoilerModeOn";
const ENABLED_KEY = "sfnEnabled";
const PREVIEW_KEY = "sfnPreviewCover";
const DEFAULT_SPOILER_ON = true;

async function getSpoilerModeOn() {
  const result = await chrome.storage.local.get({ [STORAGE_KEY]: DEFAULT_SPOILER_ON });
  return Boolean(result[STORAGE_KEY]);
}

async function getEnabled() {
  const result = await chrome.storage.local.get({ [ENABLED_KEY]: true });
  return result[ENABLED_KEY] !== false;
}

async function getPreview() {
  const result = await chrome.storage.local.get({ [PREVIEW_KEY]: false });
  return result[PREVIEW_KEY] === true;
}

async function setSpoilerModeOn(on) {
  await chrome.storage.local.set({ [STORAGE_KEY]: Boolean(on) });
  await updateActionTitle(Boolean(on));
  return Boolean(on);
}

async function updateActionTitle(spoilerOn) {
  const enabled = await getEnabled();
  const title = !enabled
    ? "Spoiler Free Nugs is off (open to turn on)"
    : spoilerOn
      ? "Spoiler Free Nugs — spoilers hidden (open to reveal)"
      : "Spoiler Free Nugs — spoilers revealed (open to hide)";
  try {
    await chrome.action.setTitle({ title });
  } catch {
    // action API may be unavailable in some test hosts
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(STORAGE_KEY);
  if (existing[STORAGE_KEY] === undefined) {
    await chrome.storage.local.set({ [STORAGE_KEY]: DEFAULT_SPOILER_ON });
  }
  await updateActionTitle(await getSpoilerModeOn());
});

chrome.runtime.onStartup.addListener(async () => {
  await updateActionTitle(await getSpoilerModeOn());
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (!changes[STORAGE_KEY] && !changes[ENABLED_KEY]) return;
  const spoilerOn = changes[STORAGE_KEY]
    ? Boolean(changes[STORAGE_KEY].newValue)
    : undefined;
  if (spoilerOn === undefined) {
    getSpoilerModeOn().then(updateActionTitle);
    return;
  }
  updateActionTitle(spoilerOn);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "sfn:getState") {
    Promise.all([getSpoilerModeOn(), getEnabled(), getPreview()]).then(
      ([spoilerModeOn, enabled, preview]) => {
        sendResponse({ spoilerModeOn, enabled, preview });
      }
    );
    return true;
  }

  if (message.type === "sfn:setPreview") {
    chrome.storage.local
      .set({ [PREVIEW_KEY]: Boolean(message.preview) })
      .then(() => Promise.all([getSpoilerModeOn(), getEnabled(), getPreview()]))
      .then(([spoilerModeOn, enabled, preview]) => {
        sendResponse({ spoilerModeOn, enabled, preview });
      });
    return true;
  }

  if (message.type === "sfn:setEnabled") {
    chrome.storage.local
      .set({ [ENABLED_KEY]: Boolean(message.enabled) })
      .then(() => Promise.all([getSpoilerModeOn(), getEnabled(), getPreview()]))
      .then(([spoilerModeOn, enabled, preview]) => {
        sendResponse({ spoilerModeOn, enabled, preview });
      });
    return true;
  }

  if (message.type === "sfn:setState") {
    setSpoilerModeOn(Boolean(message.spoilerModeOn)).then((spoilerModeOn) => {
      sendResponse({ spoilerModeOn });
    });
    return true;
  }

  if (message.type === "sfn:toggle") {
    getSpoilerModeOn()
      .then((on) => setSpoilerModeOn(!on))
      .then((spoilerModeOn) => {
        sendResponse({ spoilerModeOn });
      });
    return true;
  }
});
