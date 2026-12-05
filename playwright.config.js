// @ts-check
const { defineConfig } = require("@playwright/test");
const path = require("path");

const extensionPath = path.join(__dirname, "extension");

module.exports = defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  webServer: {
    command: "npx --yes serve fixtures -l 4173 --no-port-switching",
    port: 4173,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  use: {
    headless: false,
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium-extension",
      use: {
        trace: "on-first-retry",
      },
    },
  ],
  metadata: {
    extensionPath,
  },
});
