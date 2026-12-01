// Playwright configuration for the Jahgenda end-to-end tests (`make e2e` or `npx playwright test`).
// `vite preview` serves the production build (dist/ of the repo root, built by `make build` /
// `npm run build` first) on port 4173 – the same files GitHub Pages serves.
// Projects (the full phone matrix, S11): every spec runs on all five – a 1280×800 desktop Chrome, an
// iPhone 13 (emulated in Chromium), a small Android phone (Chromium 360×780, touch), the iPhone 13 in WebKit
// and an iPhone SE in WebKit (375×667) at 200 % text (A18: the largest text a visitor sets, from the first
// paint on; `textScale` in helpers.js). The live smoke after a deploy has its own config
// (playwright.live.config.js).
// @ts-check
const { defineConfig, devices } = require("@playwright/test");

// E2E_PORT lets a second checkout run the suite at the same time (default 4173).
const PORT = Number(process.env.E2E_PORT) || 4173;
const BASE = `http://127.0.0.1:${PORT}/`;

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: 0,
  // Four workers locally: the suite stays fast (~10 s) and no longer starves itself – or a second
  // Playwright run on the same machine – into 30 s test timeouts.
  workers: process.env.CI ? 2 : 4,
  // Locally the list is enough; in CI the HTML report is uploaded on failure.
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE,
    locale: "de-CH",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    // The service worker would cache pages across tests; the PWA itself is not under test here.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "Desktop Chrome",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "iPhone 13",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    {
      name: "Android 360",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true },
    },
    {
      name: "iPhone WebKit",
      use: { ...devices["iPhone 13"] },
    },
    {
      name: "iPhone SE WebKit",
      use: { ...devices["iPhone SE (3rd gen)"], textScale: 2 },
    },
  ],
  webServer: {
    // Serves THIS checkout's build (dist/ in the parent of e2e/), never the dev server on 5173. The
    // preview binds 127.0.0.1 (vite.config.js); the fixture route on data/shows.json works as before.
    command: `cd .. && npx vite preview --port ${PORT} --strictPort`,
    url: `${BASE}index.html`,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
