/**
 * Spoiler Free Nugs — content script
 * Masks spoiler surfaces on active player + show/setlist views only.
 * Library / search / browse are out of scope for v1.
 */

(() => {
  if (globalThis.__sfnStarted) return;
  globalThis.__sfnStarted = true;

  const STORAGE_KEY = "spoilerModeOn";
  const ENABLED_KEY = "sfnEnabled";
  const PREVIEW_KEY = "sfnPreviewCover";
  const DEFAULT_SPOILER_ON = true;
  const TOGGLE_ID = "sfn-reveal-toggle";
  const FAIL_ID = "sfn-fail-cover";

  let applying = false;
  let enabled = true;
  let previewCover = false;

  /**
   * Page-scope detection.
   * - Fixtures: data-sfn-surface on <html> or <body>
   * - Live Nugs (heuristic): show/player routes, not library/search/browse
   */
  function detectScope() {
    const marked =
      document.documentElement.getAttribute("data-sfn-surface") ||
      document.body?.getAttribute("data-sfn-surface");

    if (marked === "player-show") return "player-show";
    if (marked === "library" || marked === "search" || marked === "browse") {
      return "out-of-scope";
    }

    const path = (location.pathname || "").toLowerCase();
    const search = (location.search || "").toLowerCase();

    if (
      path.includes("/search") ||
      path.includes("/library") ||
      path.includes("/browse") ||
      path.includes("/my-collection") ||
      search.includes("q=")
    ) {
      return "out-of-scope";
    }

    // Live Nugs show pages are /release/:id and /livestream/:id (not /show).
    // /live matches /livestream as well. Home, library, browse, and search stay out.
    if (
      /\/release\/\d+/.test(path) ||
      /\/livestream\/\d+/.test(path) ||
      path.includes("/play") ||
      path.includes("/player") ||
      path.includes("/show") ||
      path.includes("/concert") ||
      path.includes("/live") ||
      path.includes("/streaming") ||
      document.querySelector(
        "[data-sfn='player'], .sfn-player, [data-sfn='setlist'], .sfn-setlist, .set .track-item"
      )
    ) {
      return "player-show";
    }

    // Default for unknown nugs pages: do not mask (safer for library-like surfaces)
    return "out-of-scope";
  }

  function setRole(el, role) {
    if (!el) return;
    if (el.getAttribute("data-sfn") !== role) el.setAttribute("data-sfn", role);
  }

  function clearRole(el) {
    if (!el || !el.hasAttribute("data-sfn")) return;
    if (el.getAttribute("data-sfn-aria") === "1") {
      el.removeAttribute("aria-hidden");
      el.removeAttribute("data-sfn-aria");
    }
    el.removeAttribute("data-sfn");
    el.removeAttribute("data-sfn-placeholder");
    el.removeAttribute("data-sfn-track-index");
  }

  function trackLabel(card, fallback) {
    const hidden = [...card.children].find(
      (node) => node.tagName === "SPAN" && node.classList.contains("hidden")
    );
    const fromHidden = (hidden?.textContent || "").match(/Track\s+(\d+)/i);
    if (fromHidden) return fromHidden[1];
    const num = [...card.querySelectorAll("span")]
      .map((node) => (node.textContent || "").trim())
      .find((text) => /^\d+$/.test(text));
    return num || String(fallback);
  }

  function maskProse(el, role, spoilerOn) {
    setRole(el, role);
    if (spoilerOn) {
      el.setAttribute("aria-hidden", "true");
      el.setAttribute("data-sfn-aria", "1");
      return;
    }
    if (el.getAttribute("data-sfn-aria") === "1") {
      el.removeAttribute("aria-hidden");
      el.removeAttribute("data-sfn-aria");
    }
  }

  function maskRowName(card, label, spoilerOn) {
    if (spoilerOn) {
      const labelledby = card.getAttribute("aria-labelledby");
      if (labelledby && !card.hasAttribute("data-sfn-labelledby")) {
        card.setAttribute("data-sfn-labelledby", labelledby);
      }
      if (!card.hasAttribute("data-sfn-labelledby")) return;
      const name = `Track ${label}`;
      if (card.getAttribute("aria-label") !== name) {
        card.setAttribute("aria-label", name);
      }
      card.removeAttribute("aria-labelledby");
      return;
    }
    if (!card.hasAttribute("data-sfn-labelledby")) return;
    card.setAttribute("aria-labelledby", card.getAttribute("data-sfn-labelledby"));
    card.removeAttribute("data-sfn-labelledby");
    card.removeAttribute("aria-label");
  }

  function maskDurationLabel(el, spoilerOn) {
    if (spoilerOn) {
      const label = el.getAttribute("aria-label");
      if (label && !el.hasAttribute("data-sfn-aria-label")) {
        el.setAttribute("data-sfn-aria-label", label);
      }
      el.removeAttribute("aria-label");
      return;
    }
    if (!el.hasAttribute("data-sfn-aria-label")) return;
    el.setAttribute("aria-label", el.getAttribute("data-sfn-aria-label"));
    el.removeAttribute("data-sfn-aria-label");
  }

  function markReviews(spoilerOn) {
    const tab = [...document.querySelectorAll('[role="tab"]')].find((el) =>
      /^\s*reviews\b/i.test(el.textContent || "")
    );
    if (!tab) return;
    const controls = tab.getAttribute("aria-controls");
    let panel = controls ? document.getElementById(controls) : null;
    if (!panel && tab.getAttribute("aria-selected") === "true") {
      panel = tab.closest(".tabs")?.querySelector(".tab-content");
    }
    if (!panel) return;
    panel.querySelectorAll("div, p").forEach((el) => {
      if (el.getAttribute("data-sfn") === "track-title") return;
      if (el.closest("button") || el.querySelector("button")) return;
      if (!(el.textContent || "").trim()) return;
      maskProse(el, "review", spoilerOn);
    });
  }

  let savedMedia = null;

  function syncMediaSession(spoilerOn) {
    const session = navigator.mediaSession;
    if (!session) return;
    if (!spoilerOn) {
      if (!savedMedia) return;
      try {
        session.metadata = new MediaMetadata(savedMedia);
      } catch {
        // Metadata can be unset while the player is idle.
      }
      savedMedia = null;
      return;
    }
    const meta = session.metadata;
    if (!meta || !meta.title) return;
    const placeholder =
      document
        .querySelector(".audio-player [data-sfn-placeholder]")
        ?.getAttribute("data-sfn-placeholder") || "Track";
    if (meta.title === placeholder) return;
    if (!savedMedia || savedMedia.title !== meta.title) {
      savedMedia = {
        title: meta.title,
        artist: meta.artist || "",
        album: meta.album || "",
        artwork: [...(meta.artwork || [])].map((art) => ({
          src: art.src,
          sizes: art.sizes,
          type: art.type,
        })),
      };
    }
    try {
      session.metadata = new MediaMetadata({
        title: placeholder,
        artist: savedMedia.artist,
        album: savedMedia.album,
        artwork: savedMedia.artwork,
      });
    } catch {
      // Ignore if this world cannot write the session.
    }
  }

  function syncTooltip(el, spoilerOn) {
    if (!el) return;
    if (spoilerOn) {
      if (el.hasAttribute("title")) {
        const next = el.getAttribute("title");
        if (next && el.getAttribute("data-sfn-title") !== next) {
          el.setAttribute("data-sfn-title", next);
        }
        el.removeAttribute("title");
      }
      return;
    }
    if (el.hasAttribute("data-sfn-title")) {
      const saved = el.getAttribute("data-sfn-title");
      const text = (el.textContent || "").trim();
      if (!text || text.includes(saved)) el.setAttribute("title", saved);
      el.removeAttribute("data-sfn-title");
    }
  }

  /**
   * Tag the live player + show DOM. Stable class tokens (not CSS-module hashes):
   * .set, .track-item, .note, .audio-player, #player-title, .player-time-remaining.
   * Album art (.cover-image, .player-cover-image) and prev/next are left alone.
   * The mini player stays in scope on library/search; those result lists do not.
   */
  function markLiveSurfaces(spoilerOn) {
    const show = detectScope() === "player-show";

    if (show) {
      document.querySelectorAll(".set div, .set p, .set span").forEach((el) => {
        if (el.children.length) return;
        const text = (el.textContent || "").trim();
        if (/^\d+\s+songs?\b/i.test(text)) setRole(el, "set-summary");
      });

      document.querySelectorAll(".track-item").forEach((card, index) => {
        const title = card.querySelector(".serif");
        const label = trackLabel(card, index + 1);
        if (title) {
          setRole(title, "track-title");
          if (title.getAttribute("data-sfn-track-index") !== label) {
            title.setAttribute("data-sfn-track-index", label);
          }
          syncTooltip(title, spoilerOn);
        }
        maskRowName(card, label, spoilerOn);
        const duration = card.querySelector(
          '[aria-label^="Duration time"], [data-sfn="track-duration"]'
        );
        if (duration) {
          setRole(duration, "track-duration");
          maskDurationLabel(duration, spoilerOn);
        }
      });

      document
        .querySelectorAll("#page .note, .tab-content .note")
        .forEach((el) => maskProse(el, "show-notes", spoilerOn));
      markReviews(spoilerOn);
    } else {
      document
        .querySelectorAll(
          ".set, #page .note, .tab-content .note, .track-item .serif, .track-item [data-sfn='track-duration'], [data-sfn='set-summary'], [data-sfn='review']"
        )
        .forEach(clearRole);
      document.querySelectorAll("[data-sfn-labelledby]").forEach((card) => {
        maskRowName(card, "", false);
      });
    }

    document.querySelectorAll(".song-card").forEach((card) => {
      const title = card.querySelector(".serif");
      if (title) {
        setRole(title, "track-title");
        const match = document.getElementById(card.getAttribute("data-id") || "");
        const fromSet = match
          ?.querySelector("[data-sfn-track-index]")
          ?.getAttribute("data-sfn-track-index");
        const n = fromSet || card.getAttribute("data-index") || "";
        if (n && title.getAttribute("data-sfn-track-index") !== n) {
          title.setAttribute("data-sfn-track-index", n);
        }
        syncTooltip(title, spoilerOn);
      }
      syncTooltip(card, spoilerOn);
      const time = card.querySelector(".song-time");
      if (time) setRole(time, "track-duration");
    });

    const player = document.querySelector(".audio-player");
    if (!player) return;

    const playerTitle = player.querySelector("#player-title, .player-title");
    if (playerTitle) {
      setRole(playerTitle, "track-title");
      const active = document.querySelector('.track-item[class*="_active_"]');
      const label = active
        ? trackLabel(active, 1)
        : playerTitle.getAttribute("data-sfn-track-index") || "";
      if (label && playerTitle.getAttribute("data-sfn-track-index") !== label) {
        playerTitle.setAttribute("data-sfn-track-index", label);
      }
      syncTooltip(playerTitle, spoilerOn);
    }

    const remaining = player.querySelector(".player-time-remaining");
    if (remaining) setRole(remaining, "time-remaining");

    player
      .querySelectorAll(
        ".player-seek-bar [class*='marker'], .player-seek-bar [class*='chapter'], .player-seek-bar [class*='tick'], .seek-bar [class*='marker'], .seek-bar [class*='chapter']"
      )
      .forEach((el) => setRole(el, "scrubber-markers"));
  }

  function applyPlaceholders() {
    const titles = document.querySelectorAll(
      '[data-sfn="track-title"], .sfn-track-title'
    );
    titles.forEach((el, index) => {
      const n = el.getAttribute("data-sfn-track-index") || String(index + 1);
      const placeholder = `Track ${n}`;
      if (el.getAttribute("data-sfn-placeholder") !== placeholder) {
        el.setAttribute("data-sfn-placeholder", placeholder);
      }
    });
  }

  function applyAppButtonChrome(btn, template) {
    const contentCls = template?.querySelector(".button-content")?.className;
    const textCls = template?.querySelector(".button-text")?.className;
    if (!template || !contentCls || !textCls) return false;

    const kept = btn.querySelector(".button-text")?.textContent || btn.textContent;
    if (btn.className !== template.className) btn.className = template.className;
    let text = btn.querySelector(".button-text");
    if (!text) {
      btn.replaceChildren();
      const content = document.createElement("span");
      content.className = contentCls;
      content.setAttribute("aria-hidden", "true");
      text = document.createElement("span");
      text.className = textCls;
      text.textContent = kept;
      btn.append(content, text);
    }
    return true;
  }

  function stripAppButton(btn) {
    if (!btn.classList.contains("app-button")) return;
    const kept = btn.querySelector(".button-text")?.textContent || "";
    btn.className = "";
    btn.textContent = kept;
  }

  function placeToggle(btn) {
    const template = document.querySelector(
      ".app-button[class*='_outline_']:not(#" + TOGGLE_ID + ")"
    );
    const row = document.querySelector(".playback-controls");

    if (!template || !row) {
      stripAppButton(btn);
      const parent = document.body || document.documentElement;
      if (btn.parentElement !== parent) parent.appendChild(btn);
      return;
    }

    applyAppButtonChrome(btn, template);
    if (btn.parentElement !== row) row.appendChild(btn);
  }

  function ensureToggle(spoilerOn) {
    const scope = document.documentElement.getAttribute("data-sfn-scope");
    let btn = document.getElementById(TOGGLE_ID);

    if (scope !== "player-show") {
      if (btn) btn.remove();
      return;
    }

    const label = spoilerOn ? "Reveal spoilers" : "Hide spoilers";
    const title = spoilerOn
      ? "Show track titles, durations, and setlist"
      : "Hide track titles, durations, and setlist";

    if (!btn) {
      btn = document.createElement("button");
      btn.id = TOGGLE_ID;
      btn.type = "button";
      btn.addEventListener("click", async () => {
        try {
          const current = await chrome.storage.local.get({
            [STORAGE_KEY]: DEFAULT_SPOILER_ON,
          });
          const next = !Boolean(current[STORAGE_KEY]);
          await chrome.storage.local.set({ [STORAGE_KEY]: next });
          applyState(next);
        } catch (err) {
          console.error("[sfn] toggle failed", err);
        }
      });
    }

    placeToggle(btn);

    const labelNode = btn.querySelector(".button-text") || btn;
    if (labelNode.textContent !== label) labelNode.textContent = label;
    if (btn.getAttribute("aria-pressed") !== (spoilerOn ? "true" : "false")) {
      btn.setAttribute("aria-pressed", spoilerOn ? "true" : "false");
    }
    if (btn.title !== title) btn.title = title;
  }

  function maskFailed() {
    if (!enabled) return false;
    if (document.documentElement.getAttribute("data-sfn-spoiler") === "off") {
      return false;
    }
    if (document.documentElement.getAttribute("data-sfn-surface") === "unrecognized") {
      return true;
    }
    if (detectScope() !== "player-show") return false;

    const path = (location.pathname || "").toLowerCase();
    if (!/\/release\/\d+/.test(path) && !/\/livestream\/\d+/.test(path)) {
      return false;
    }

    const tracks = [...document.querySelectorAll(".track-item")];
    const taggedInTracks = tracks.filter((card) =>
      card.querySelector("[data-sfn='track-title']")
    ).length;
    const playerTitle = document.querySelector(
      ".audio-player #player-title, .audio-player .player-title"
    );
    const playerUntagged = !!(
      playerTitle &&
      (playerTitle.textContent || "").trim() &&
      playerTitle.getAttribute("data-sfn") !== "track-title"
    );
    const setReady = !!document.querySelector(".set");

    if (playerUntagged) return true;
    return setReady && tracks.length > 0 && taggedInTracks === 0;
  }

  let failTimer = 0;

  function removeFailCover() {
    document.body?.removeAttribute("inert");
    document.getElementById(FAIL_ID)?.remove();
  }

  function showFailCover() {
    if (document.getElementById(FAIL_ID)) return;

    const cover = document.createElement("div");
    cover.id = FAIL_ID;
    cover.setAttribute("role", "alertdialog");
    cover.setAttribute("aria-modal", "true");
    cover.setAttribute("aria-labelledby", "sfn-fail-title");

    const panel = document.createElement("div");
    panel.className = "sfn-fail-panel";

    const heading = document.createElement("h2");
    heading.id = "sfn-fail-title";
    heading.textContent = "Spoilers couldn't be hidden";

    const copy = document.createElement("p");
    copy.textContent =
      "This page doesn't match what Spoiler Free Nugs knows how to mask. Turn the extension off to keep browsing. You can turn it on again from the toolbar icon.";

    const off = document.createElement("button");
    off.type = "button";
    off.id = "sfn-fail-off";
    off.textContent = "Turn off extension";
    off.addEventListener("click", async () => {
      enabled = false;
      applyState(false);
      try {
        await chrome.storage.local.set({ [ENABLED_KEY]: false });
      } catch (err) {
        console.error("[sfn] disable failed", err);
      }
    });

    const actions = document.createElement("div");
    actions.className = "sfn-fail-actions";
    actions.append(off);
    applyAppButtonChrome(
      off,
      document.querySelector(".playback-controls .app-button[class*='_primary_']")
    );

    panel.append(heading, copy, actions);
    cover.append(panel);
    document.documentElement.appendChild(cover);
    document.body?.setAttribute("inert", "");
    off.focus();
  }

  function coverWanted() {
    if (!enabled) return false;
    if (previewCover) return true;
    return maskFailed();
  }

  function ensureFailCover() {
    if (!coverWanted()) {
      if (failTimer) {
        clearTimeout(failTimer);
        failTimer = 0;
      }
      removeFailCover();
      return;
    }
    if (document.getElementById(FAIL_ID) || failTimer) return;

    const immediate =
      previewCover ||
      document.documentElement.getAttribute("data-sfn-surface") ===
        "unrecognized";
    if (immediate) {
      showFailCover();
      return;
    }

    failTimer = setTimeout(() => {
      failTimer = 0;
      if (coverWanted()) showFailCover();
    }, 700);
  }

  function currentSpoilerOn() {
    return document.documentElement.getAttribute("data-sfn-spoiler") !== "off";
  }

  function setPreview(next) {
    previewCover = Boolean(next);
    applyState(currentSpoilerOn());
    chrome.storage.local.set({ [PREVIEW_KEY]: previewCover }).catch((err) => {
      console.error("[sfn] preview failed", err);
    });
  }

  function applyState(spoilerOn) {
    applying = true;
    try {
      document.documentElement.setAttribute(
        "data-sfn-preview",
        previewCover ? "on" : "off"
      );
      if (!enabled) {
        document.documentElement.setAttribute("data-sfn-enabled", "off");
        document.documentElement.setAttribute("data-sfn-spoiler", "off");
        removeFailCover();
        document.getElementById(TOGGLE_ID)?.remove();
        return;
      }
      document.documentElement.setAttribute("data-sfn-enabled", "on");
      const scope = detectScope();
      const nextSpoiler = spoilerOn ? "on" : "off";
      if (document.documentElement.getAttribute("data-sfn-scope") !== scope) {
        document.documentElement.setAttribute("data-sfn-scope", scope);
      }
      if (
        document.documentElement.getAttribute("data-sfn-spoiler") !==
        nextSpoiler
      ) {
        document.documentElement.setAttribute("data-sfn-spoiler", nextSpoiler);
      }
      markLiveSurfaces(spoilerOn);
      applyPlaceholders();
      syncMediaSession(spoilerOn);
      ensureToggle(spoilerOn);
      ensureFailCover();
    } finally {
      // Release after microtasks so our own DOM writes are ignored by the observer.
      queueMicrotask(() => {
        applying = false;
      });
    }
  }

  async function readInitialState() {
    try {
      const result = await chrome.storage.local.get({
        [STORAGE_KEY]: DEFAULT_SPOILER_ON,
        [ENABLED_KEY]: true,
        [PREVIEW_KEY]: false,
      });
      enabled = result[ENABLED_KEY] !== false;
      previewCover = result[PREVIEW_KEY] === true;
      return Boolean(result[STORAGE_KEY]);
    } catch {
      enabled = true;
      return DEFAULT_SPOILER_ON;
    }
  }

  function watchDom() {
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (applying || scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        if (applying || !enabled) return;
        const spoilerOn =
          document.documentElement.getAttribute("data-sfn-spoiler") !== "off";
        markLiveSurfaces(spoilerOn);
        applyPlaceholders();
        const scope = detectScope();
        if (document.documentElement.getAttribute("data-sfn-scope") !== scope) {
          document.documentElement.setAttribute("data-sfn-scope", scope);
        }
        ensureToggle(spoilerOn);
        ensureFailCover();
        syncMediaSession(spoilerOn);
      });
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["title"],
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (
      !changes[STORAGE_KEY] &&
      !changes[ENABLED_KEY] &&
      !changes[PREVIEW_KEY]
    ) {
      return;
    }
    if (changes[ENABLED_KEY]) enabled = changes[ENABLED_KEY].newValue !== false;
    if (changes[PREVIEW_KEY]) previewCover = changes[PREVIEW_KEY].newValue === true;
    if (changes[STORAGE_KEY]) {
      applyState(Boolean(changes[STORAGE_KEY].newValue));
      return;
    }
    chrome.storage.local
      .get({ [STORAGE_KEY]: DEFAULT_SPOILER_ON })
      .then((result) => {
        applyState(Boolean(result[STORAGE_KEY]));
      })
      .catch(() => {
        applyState(DEFAULT_SPOILER_ON);
      });
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.altKey && event.shiftKey && event.code === "KeyM") {
        event.preventDefault();
        setPreview(!previewCover);
        return;
      }
      if (event.key === "Escape" && previewCover) {
        event.preventDefault();
        setPreview(false);
      }
    },
    true
  );

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "sfn:stateChanged") {
      applyState(Boolean(message.spoilerModeOn));
    }
  });

  readInitialState().then((spoilerOn) => {
    applyState(spoilerOn);
    watchDom();
    setInterval(() => {
      if (!enabled) return;
      const spoilerOn =
        document.documentElement.getAttribute("data-sfn-spoiler") !== "off";
      syncMediaSession(spoilerOn);
    }, 1000);
  });
})();
