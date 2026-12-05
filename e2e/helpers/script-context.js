const playwright = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const base = playwright.test;

const scriptPath = path.resolve(__dirname, "..", "..", "spoiler-free-nugs.user.js");

/**
 * Inject the userscript before each fixture page loads.
 * A fresh context keeps localStorage from leaking between tests.
 */
const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  context: async ({ browser }, use) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    await context.addInitScript({
      content: fs.readFileSync(scriptPath, "utf8"),
    });
    await use(context);
    await context.close();
  },
});

async function waitForScript(page) {
  await page.waitForFunction(
    () =>
      document.readyState !== "loading" &&
      document.documentElement.hasAttribute("data-sfn-scope"),
    null,
    { timeout: 20_000 }
  );
}

module.exports = {
  test,
  expect: playwright.expect,
  scriptPath,
  waitForScript,
};
