const playwright = require("@playwright/test");
const path = require("path");
const fs = require("fs");
const os = require("os");

const base = playwright.test;
const { chromium } = require("playwright");

const sourceExtensionPath = path.resolve(__dirname, "..", "..", "extension");

function stageTestExtension() {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "sfn-ext-"));
  fs.cpSync(sourceExtensionPath, dest, { recursive: true });
  const manifestPath = path.join(dest, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const fixtures = ["http://127.0.0.1/*", "http://localhost/*"];
  manifest.host_permissions = [
    ...new Set([...(manifest.host_permissions || []), ...fixtures]),
  ];
  for (const script of manifest.content_scripts || []) {
    script.matches = [...new Set([...(script.matches || []), ...fixtures])];
  }
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return dest;
}

async function waitForServiceWorker(context) {
  let sw = context.serviceWorkers()[0];
  if (!sw) {
    sw = await context.waitForEvent("serviceworker", { timeout: 15_000 });
  }
  return sw;
}

/**
 * Launch Playwright Chromium with the unpacked extension loaded.
 * Use headed mode under xvfb — MV3 content scripts do not inject in headless shell.
 * Fixtures are served over http://127.0.0.1 so content_scripts match.
 */
const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sfn-pw-"));
    const extensionPath = stageTestExtension();

    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-first-run",
        "--no-default-browser-check",
      ],
      viewport: { width: 1280, height: 800 },
    });

    await waitForServiceWorker(context);

    await use(context);
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(extensionPath, { recursive: true, force: true });
  },

  page: async ({ context }, use) => {
    // Always open a fresh tab; the default about:blank tab is unreliable
    // for content-script injection across sequential tests.
    const page = await context.newPage();
    await use(page);
    await page.close().catch(() => {});
  },
});

async function waitForExtension(page) {
  await page.waitForFunction(
    () => document.documentElement.hasAttribute("data-sfn-scope"),
    null,
    { timeout: 20_000 }
  );
}

module.exports = {
  test,
  expect: playwright.expect,
  extensionPath: sourceExtensionPath,
  waitForExtension,
};
