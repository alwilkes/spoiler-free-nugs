const statusEl = document.getElementById("status");
const toggleEl = document.getElementById("toggle");
const previewEl = document.getElementById("preview");

let extensionOn = true;
let previewOn = false;

function render(spoilerModeOn, enabled, preview) {
  extensionOn = enabled !== false;
  previewOn = preview === true;
  previewEl.hidden = !extensionOn;
  previewEl.textContent = previewOn ? "Hide failure screen" : "Show failure screen";
  previewEl.setAttribute("aria-pressed", previewOn ? "true" : "false");
  if (!extensionOn) {
    statusEl.textContent = "Extension is off";
    toggleEl.textContent = "Turn on";
    toggleEl.setAttribute("aria-pressed", "false");
    return;
  }
  statusEl.textContent = spoilerModeOn
    ? "Spoilers are hidden"
    : "Spoilers are revealed";
  toggleEl.textContent = spoilerModeOn ? "Reveal spoilers" : "Hide spoilers";
  toggleEl.setAttribute("aria-pressed", spoilerModeOn ? "true" : "false");
}

function send(type, extra) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, ...extra }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

async function init() {
  try {
    const state = await send("sfn:getState");
    render(
      Boolean(state?.spoilerModeOn),
      state?.enabled !== false,
      state?.preview === true
    );
  } catch (err) {
    statusEl.textContent = "Could not read spoiler state";
    console.error(err);
  }
}

toggleEl.addEventListener("click", async () => {
  try {
    if (!extensionOn) {
      const state = await send("sfn:setEnabled", { enabled: true });
      render(
        Boolean(state?.spoilerModeOn),
        state?.enabled !== false,
        state?.preview === true
      );
      return;
    }
    const state = await send("sfn:toggle");
    render(Boolean(state?.spoilerModeOn), true, previewOn);
  } catch (err) {
    statusEl.textContent = "Toggle failed";
    console.error(err);
  }
});

previewEl.addEventListener("click", async () => {
  try {
    const state = await send("sfn:setPreview", { preview: !previewOn });
    render(
      Boolean(state?.spoilerModeOn),
      state?.enabled !== false,
      state?.preview === true
    );
  } catch (err) {
    statusEl.textContent = "Preview failed";
    console.error(err);
  }
});

init();
