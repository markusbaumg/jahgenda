// «In Kalender» in the installed iPhone app (story S6): on an iPhone the calendar action opens the show's own
// file, ics/<id>.ics (scripts/make_ics.py writes one per show at deploy), which Safari and the installed app
// hand to the calendar sheet – a blob download is unreliable there. The page stays where it was. Offline,
// and on every other device, the page still builds the file itself and downloads it as a blob.
// A file that does not come – its show left the data after the page loaded it (GitHub Pages: 404), or the
// network drops while the phone still says online – leads straight back to the list, never to an error page
// the installed app has no way out of: public/404.html, and the service worker's way-back page.
// (The calendar sheet itself, and the installed app, cannot be emulated: that is a device check.)
const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const { FIXTURE, useFixture, openList } = require("./helpers");

// What GitHub Pages answers for a missing file: the site's 404.html (the build copies public/404.html into
// dist/, which make e2e builds first), with status 404, at the address that was asked for.
const NOT_FOUND = fs.readFileSync(path.join(__dirname, "..", "..", "dist", "404.html"), "utf8");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await openList(page);
});

// The first row's calendar button (a desktop shows the actions on hover) and the show id behind it.
async function firstCal(page, isMobile) {
  const row = page.locator("#list .show").first();
  if (!isMobile) await row.hover();
  return { cal: row.locator('[data-act="cal"]'), id: await row.getAttribute("data-id") };
}

// Every address the tab's top frame commits, in order.
const committed = (page) => {
  const urls = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) urls.push(f.url());
  });
  return urls;
};

// Tap «In Kalender» for a file that does not come: the tab goes to ics/<id>.ics, comes straight back to the
// address it had, and the list is there and works – the next tap downloads the file.
async function tapAndComeBack(page, { cal, id }, baseURL) {
  const file = new URL(`ics/${id}.ics`, baseURL).href;
  const before = page.url();
  const urls = committed(page);
  await cal.click();
  await expect.poll(() => urls).toContain(file);
  await expect.poll(() => urls.at(-1)).toBe(before);
  await expect(page).toHaveURL(before);
  await expect(page.locator("#list .show").first()).toBeVisible();
  return file;
}

// Every request for a per-show file the page makes.
const icsRequests = (page) => {
  const urls = [];
  page.on("request", (r) => {
    if (/\/ics\/[^/]+\.ics$/.test(new URL(r.url()).pathname)) urls.push(r.url());
  });
  return urls;
};

test("on an iPhone the calendar action opens ics/<id>.ics and the page stays usable", async ({
  page,
  isMobile,
  baseURL,
}) => {
  test.skip(!isMobile, "the iPhone 13 project (an iPhone user agent)");
  expect(await page.evaluate(() => navigator.userAgent)).toContain("iPhone");
  const { cal, id } = await firstCal(page, isMobile);
  const before = page.url();
  const requests = icsRequests(page);
  const download = page.waitForEvent("download");
  await cal.click();
  const file = await download;
  // The real file next to the page, not a blob: the URL the calendar sheet gets.
  expect(file.url()).toBe(new URL(`ics/${id}.ics`, baseURL).href);
  expect(file.suggestedFilename()).toBe(`${id}.ics`);
  expect(fs.readFileSync(await file.path(), "utf8")).toContain(`UID:${id}@jahgenda`);
  expect(requests).toEqual([new URL(`ics/${id}.ics`, baseURL).href]);
  await expect(cal.locator(".fb")).toHaveText("Gespeichert");
  // Nothing navigated away: same address, the list still there and still answering taps.
  expect(page.url()).toBe(before);
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.upcoming);
  const again = page.waitForEvent("download");
  await cal.click();
  expect((await again).url()).toBe(new URL(`ics/${id}.ics`, baseURL).href);
});

test("on an iPhone without network the calendar action falls back to the blob", async ({
  page,
  isMobile,
  context,
}) => {
  test.skip(!isMobile, "the iPhone 13 project (an iPhone user agent)");
  const { cal, id } = await firstCal(page, isMobile);
  const requests = icsRequests(page);
  await context.setOffline(true);
  const download = page.waitForEvent("download");
  await cal.click();
  const file = await download;
  expect(file.url()).toMatch(/^blob:/);
  expect(file.suggestedFilename()).toBe(`${id}.ics`);
  expect(requests).toEqual([]);
  await expect(cal.locator(".fb")).toHaveText("Gespeichert");
  await context.setOffline(false);
});

test("on a desktop the calendar action still downloads the page's own .ics (blob)", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the Desktop Chrome project");
  const { cal, id } = await firstCal(page, isMobile);
  const requests = icsRequests(page);
  const download = page.waitForEvent("download");
  await cal.click();
  const file = await download;
  expect(file.url()).toMatch(/^blob:/);
  expect(file.suggestedFilename()).toBe(`${id}.ics`);
  expect(requests).toEqual([]);
});

test("on an iPhone a per-show file that is gone leads straight back to the list", async ({
  page,
  isMobile,
  baseURL,
}) => {
  test.skip(!isMobile, "the iPhone 13 project (an iPhone user agent)");
  const row = await firstCal(page, isMobile);
  const gone = (route) => route.fulfill({ status: 404, contentType: "text/html", body: NOT_FOUND });
  await page.route(`**/ics/${row.id}.ics`, gone);
  await tapAndComeBack(page, row, baseURL);
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.upcoming);
  // Still usable: once the file is there again, the same button opens it.
  await page.unroute(`**/ics/${row.id}.ics`, gone);
  const download = page.waitForEvent("download");
  await (await firstCal(page, isMobile)).cal.click();
  expect((await download).url()).toBe(new URL(`ics/${row.id}.ics`, baseURL).href);
});

test.describe("with the service worker, as in the installed app", () => {
  // The PWA store unregisters the worker on 127.0.0.1, so this visits the same server as jah.localhost
  // (pwa.spec.js does the same).
  test.use({
    serviceWorkers: "allow",
    baseURL: `http://jah.localhost:${Number(process.env.E2E_PORT) || 4173}/`,
  });

  for (const [what, answer] of [
    ["is gone (404)", (route) => route.fulfill({ status: 404, contentType: "text/html", body: "Not Found" })],
    ["does not come (the network drops)", (route) => route.abort("internetdisconnected")],
  ]) {
    test(`on an iPhone a per-show file that ${what} leads straight back to the list`, async ({
      page,
      context,
      isMobile,
      baseURL,
    }) => {
      test.skip(!isMobile, "the iPhone 13 project (an iPhone user agent)");
      await page.evaluate(() => navigator.serviceWorker.ready);
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 })
        .toBe(true);
      const row = await firstCal(page, isMobile);
      // context.route: the worker's own fetch of the file (page.route never sees what a worker handles).
      await context.route(`**/ics/${row.id}.ics`, answer);
      await tapAndComeBack(page, row, baseURL);
    });
  }
});
