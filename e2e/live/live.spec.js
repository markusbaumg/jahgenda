// Post-deploy smoke against the live site (PLAN A3): HTTPS gives a secure context (service worker,
// clipboard, share sheet, install prompt), the worker registers, and after one visit the agenda still
// loads offline. Run by pages.yml after each deploy and by `make smoke-live`; never part of `make e2e`.
const { test, expect } = require("@playwright/test");

// Rows, or – on a day without upcoming shows – the empty state: either way the agenda is there.
const agenda = (page) => page.locator("#list .show, #status .big");

test("the live site is a secure context, registers its worker and loads offline after a visit", async ({
  page,
  context,
}) => {
  const res = await page.goto("/");
  expect(res && res.ok(), "the page answers").toBe(true);
  expect(new URL(page.url()).protocol, "served over https").toBe("https:");
  expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
  await expect(agenda(page).first()).toBeVisible();
  const online = await agenda(page).count();

  // The worker: registered and active for this page.
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toBe(new URL("./", page.url()).href);
  // Its install step caches the data; offline, the reload is served from the caches.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const c = await caches.open("jahgenda-data");
          return Boolean(await c.match("data/shows.json"));
        }),
      { timeout: 30_000 },
    )
    .toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(agenda(page).first()).toBeVisible();
    expect(await agenda(page).count()).toBe(online);
    await expect(page.locator("#updated")).toContainText("Offline");
  } finally {
    await context.setOffline(false);
  }
});

test("http redirects to https", async ({ request }) => {
  const base = new URL(process.env.LIVE_URL || "https://jahgenda.ch/");
  test.skip(base.protocol !== "https:", "LIVE_URL is not an https address");
  const res = await request.get(`http://${base.host}${base.pathname}`, { maxRedirects: 0 });
  expect([301, 302, 307, 308]).toContain(res.status());
  expect(res.headers()["location"] || "").toMatch(/^https:\/\//);
});
