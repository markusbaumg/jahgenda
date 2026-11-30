// The post-deploy smoke (PLAN A3): the live site, not the local build – `make smoke-live`, and pages.yml
// after every deploy. Outside `make e2e` on purpose (it needs the network and tests what visitors get).
// LIVE_URL points it at another address (default https://jahgenda.ch/).
// @ts-check
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./live",
  timeout: 60_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 2 : 0, // a deploy may still be propagating through the CDN
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.LIVE_URL || "https://jahgenda.ch/",
    locale: "de-CH",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  projects: [{ name: "Desktop Chrome", use: { ...devices["Desktop Chrome"] } }],
});
