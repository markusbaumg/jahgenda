// «In Kalender» in the installed iPhone app (story S6): on an iPhone the calendar action opens the show's own
// file, ics/<id>.ics (scripts/make_ics.py writes one per show at deploy), which Safari and the installed app
// hand to the calendar sheet – a blob download is unreliable there. The page stays where it was. Offline,
// and on every other device, the page still builds the file itself and downloads it as a blob.
// (The calendar sheet itself, and the installed app, cannot be emulated: that is a device check.)
const fs = require("node:fs");
const { test, expect } = require("@playwright/test");
const { FIXTURE, useFixture, openList } = require("./helpers");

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
