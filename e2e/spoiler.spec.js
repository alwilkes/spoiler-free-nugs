const { test, expect, waitForScript } = require("./helpers/script-context");

const PLAYER_URL = "http://127.0.0.1:4173/player-show.html";
const LIBRARY_URL = "http://127.0.0.1:4173/library.html";
const UNRECOGNIZED_URL = "http://127.0.0.1:4173/unrecognized-show.html";

test.describe("Spoiler Free Nugs — player/show masking", () => {
  test("masks by default and reveal toggle shows then re-hides spoilers", async ({
    page,
  }) => {
    await page.goto(PLAYER_URL, { waitUntil: "domcontentloaded" });
    await waitForScript(page);

    await expect(page.locator("html")).toHaveAttribute(
      "data-sfn-scope",
      "player-show"
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-sfn-spoiler",
      "on"
    );

    const nowPlaying = page.locator('.now-playing [data-sfn="track-title"]');
    await expect(nowPlaying).toHaveAttribute(
      "data-sfn-placeholder",
      "Track 3"
    );

    // Masked via CSS: color transparent + placeholder ::after
    await expect(nowPlaying).toHaveCSS("color", "rgba(0, 0, 0, 0)");

    const total = page.locator('[data-sfn="time-total"]');
    await expect(total).toHaveCSS("visibility", "hidden");

    const setTitle = page.locator('[data-sfn="setlist"] [data-sfn="track-title"]').first();
    await expect(setTitle).toHaveAttribute("data-sfn-placeholder", "Track 1");
    await expect(setTitle).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    const setFilter = await page
      .locator('[data-sfn="setlist"]')
      .evaluate((el) => getComputedStyle(el).filter);
    expect(setFilter === "none" || !setFilter.includes("blur")).toBeTruthy();

    const setSummary = page.getByTestId("set-summary");
    await expect(setSummary).toHaveAttribute("data-sfn", "set-summary");
    await expect(setSummary).toBeHidden();
    await expect(page.locator("#sfn-fail-cover")).toHaveCount(0);

    const queueTitle = page.locator(".song-card .serif");
    await expect(queueTitle).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await expect(queueTitle).toHaveAttribute("data-sfn-placeholder", "Track 2");
    await expect(page.locator(".song-time")).toHaveCSS("visibility", "hidden");
    await expect(page.locator(".song-card")).not.toHaveAttribute("title");

    const scrubber = page.locator(".scrubber");
    await expect(page.locator(".scrubber .bar")).toHaveCSS("visibility", "hidden");
    const centered = await scrubber.evaluate((row) => {
      const time = row.querySelector('[data-sfn="time-position"]');
      const rowBox = row.getBoundingClientRect();
      const timeBox = time.getBoundingClientRect();
      const rowMid = rowBox.left + rowBox.width / 2;
      const timeMid = timeBox.left + timeBox.width / 2;
      return Math.abs(rowMid - timeMid) < 2;
    });
    expect(centered).toBe(true);

    // Album art stays visible
    const art = page.locator('[data-sfn="album-art"] img');
    await expect(art).toBeVisible();
    await expect(art).toHaveCSS("opacity", "1");

    // Skip / next / prev remain available
    for (const id of ["prev", "play", "next", "skip"]) {
      const btn = page.getByTestId(id);
      await expect(btn).toBeVisible();
      await expect(btn).toBeEnabled();
    }

    // Position time can remain visible
    await expect(page.locator('[data-sfn="time-position"]')).toBeVisible();

    // Reveal
    const toggle = page.locator("#sfn-reveal-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveText("Reveal spoilers");

    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-sfn-spoiler",
      "off"
    );
    await expect(toggle).toHaveText("Hide spoilers");

    const color = await nowPlaying.evaluate(
      (el) => getComputedStyle(el).color
    );
    expect(color).not.toBe("rgba(0, 0, 0, 0)");
    await expect(nowPlaying).toContainText("Tweezer");

    await expect(page.locator('[data-sfn="time-total"]')).toHaveCSS(
      "visibility",
      "visible"
    );
    await expect(page.locator(".scrubber .bar")).toHaveCSS(
      "visibility",
      "visible"
    );
    await expect(setTitle).toContainText("Sample in a Jar");
    await expect(setSummary).toBeVisible();
    await expect(setSummary).toContainText("4 songs, 21 min");
    const setColor = await setTitle.evaluate((el) => getComputedStyle(el).color);
    expect(setColor).not.toBe("rgba(0, 0, 0, 0)");

    // Re-hide
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-sfn-spoiler",
      "on"
    );
    await expect(toggle).toHaveText("Reveal spoilers");
    await expect(nowPlaying).toHaveCSS("color", "rgba(0, 0, 0, 0)");

    await page.keyboard.press("Alt+Shift+KeyP");
    const cover = page.locator("#sfn-fail-cover");
    await expect(cover).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-sfn-preview", "on");
    await expect(page.locator("html")).toHaveAttribute("data-sfn-spoiler", "on");
    await page.keyboard.press("Escape");
    await expect(cover).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-sfn-preview", "off");
    await expect(nowPlaying).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  });

  test("does not show the corner reveal button while a show page is still loading", async ({
    page,
  }) => {
    await page.route("**/release/42", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><head><title>Show</title></head><body></body></html>",
      });
    });

    await page.goto("http://127.0.0.1:4173/release/42", {
      waitUntil: "domcontentloaded",
    });
    await waitForScript(page);

    const toggle = page.locator("#sfn-reveal-toggle");
    await expect(toggle).toBeHidden();

    await page.evaluate(() => {
      const row = document.createElement("div");
      row.className = "playback-controls";
      const outline = document.createElement("button");
      outline.className = "app-button _outline_test";
      outline.type = "button";
      const content = document.createElement("span");
      content.className = "button-content _c";
      const text = document.createElement("span");
      text.className = "button-text _t";
      text.textContent = "Play";
      outline.append(content, text);
      row.append(outline);
      document.body.append(row);
    });

    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveClass(/app-button/);
    await expect(toggle).toHaveText("Reveal spoilers");
    await expect(toggle).toHaveCSS("position", "static");
    const inRow = await toggle.evaluate((el) =>
      el.parentElement?.classList.contains("playback-controls")
    );
    expect(inRow).toBe(true);
  });

  test("does not mask library / browse surfaces", async ({ page }) => {
    await page.goto(LIBRARY_URL, { waitUntil: "domcontentloaded" });
    await waitForScript(page);

    await expect(page.locator("html")).toHaveAttribute(
      "data-sfn-scope",
      "out-of-scope"
    );

    await expect(page.locator("#sfn-reveal-toggle")).toHaveCount(0);

    const title = page.getByTestId("library-title").first();
    await expect(title).toBeVisible();
    await expect(title).toContainText("Madison Square Garden");
    await expect(title).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await expect(page.locator("#sfn-fail-cover")).toHaveCount(0);
  });

  test("covers the page when a show cannot be masked", async ({ page }) => {
    await page.goto(UNRECOGNIZED_URL, { waitUntil: "domcontentloaded" });
    await waitForScript(page);

    const cover = page.locator("#sfn-fail-cover");
    await expect(cover).toBeVisible();
    await expect(page.getByRole("heading", { name: "Spoilers couldn't be hidden" })).toBeVisible();
    await expect(page.locator("#sfn-fail-back")).toHaveCount(0);
    await expect(page.locator("#sfn-fail-off")).toHaveText("Turn mask off");
    await expect(page.locator("#sfn-fail-off")).toHaveCSS(
      "background-color",
      "rgb(159, 55, 242)"
    );
    await expect(page.locator("#sfn-fail-off")).toHaveCSS("text-transform", "uppercase");
    await expect(page.locator("#sfn-fail-title")).toHaveCSS("font-size", "24px");

    const box = await cover.boundingBox();
    expect(box.width).toBeGreaterThan(1200);
    expect(box.height).toBeGreaterThan(700);

    await page.locator("#sfn-fail-off").click();
    await expect(cover).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-sfn-enabled", "off");
    await expect(page.locator("#sfn-enable-toggle")).toHaveCount(0);
    await expect(page.locator("#leak")).toBeVisible();
    await expect(page.locator("#leak")).toContainText("Tweezer");

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForScript(page);
    await expect(page.locator("html")).toHaveAttribute("data-sfn-enabled", "off");
    await expect(cover).toHaveCount(0);

    await page.evaluate(() => localStorage.setItem("sfn.version", "0.0.0"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForScript(page);
    await expect(cover).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-sfn-enabled", "on");
    await expect(page.locator("#sfn-enable-toggle")).toHaveCount(0);
  });

  test("remembers the reveal choice in this tab and others", async ({ page }) => {
    const other = await page.context().newPage();
    await page.goto(PLAYER_URL, { waitUntil: "domcontentloaded" });
    await other.goto(PLAYER_URL, { waitUntil: "domcontentloaded" });
    await waitForScript(page);
    await waitForScript(other);

    await page.locator("#sfn-reveal-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-sfn-spoiler", "off");
    await expect(other.locator("html")).toHaveAttribute("data-sfn-spoiler", "off");
    await expect(other.locator("#sfn-reveal-toggle")).toHaveText("Hide spoilers");

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForScript(page);
    await expect(page.locator("html")).toHaveAttribute("data-sfn-spoiler", "off");
    await expect(page.locator("#sfn-reveal-toggle")).toHaveText("Hide spoilers");
    await other.close();
  });
});
