// «In meinen Kalender» in the show sheet (stories S6, S8): on an iPhone it opens the show's own file,
// ics/<id>.ics (scripts/make_ics.py writes one per show at deploy), which Safari and the installed app hand to
// the calendar sheet – a blob download is unreliable there. The page stays where it was. Offline, and on a
// Mac, the page builds the file itself and downloads it as a blob; every other device gets Google Calendar
// in a new tab (A14).
// A file that does not come – its show left the data after the page loaded it (GitHub Pages: 404), or the
// network drops while the phone still says online – leads straight back to the list, never to an error page
// the installed app has no way out of: public/404.html, and the service worker's way-back page.
// (The calendar sheet itself, and the installed app, cannot be emulated: that is a device check.)
const fs = require("node:fs");
const path = require("node:path");
const { test, expect, FIXTURE, useFixture, openList, showSheet } = require("./helpers");

// What GitHub Pages answers for a missing file: the site's 404.html (the build copies public/404.html into
// dist/, which make e2e builds first), with status 404, at the address that was asked for.
const NOT_FOUND = fs.readFileSync(path.join(__dirname, "..", "..", "dist", "404.html"), "utf8");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await openList(page);
});

// The first row's show sheet: its «In meinen Kalender» button and the show id behind it.
async function firstCal(page) {
  const row = page.locator("#list .show").first();
  const id = await row.getAttribute("data-id");
  await row.locator("button.row").click();
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  return { cal: sheet.locator('[data-act="cal"]'), id, sheet };
}

// Every address the tab's top frame commits, in order.
const committed = (page) => {
  const urls = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) urls.push(f.url());
  });
  return urls;
};

// Tap «In meinen Kalender» for a file that does not come: the tab goes to ics/<id>.ics, comes straight back
// to the address it had, and the list is there and works – the next tap downloads the file.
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

// What became of the per-show file the tap asked for: Chromium downloads it; WebKit hands a text/calendar
// answer to the system (on an iPhone the calendar sheet) and Playwright sees no download there, so the
// answer itself counts – its address and type; its body (null) stays with the system (response.text()
// never settles there). Call it before the tap.
async function calendarFile(page, browserName) {
  if (browserName !== "webkit") {
    const file = await page.waitForEvent("download");
    return {
      url: file.url(),
      name: file.suggestedFilename(),
      body: fs.readFileSync(await file.path(), "utf8"),
    };
  }
  const res = await page.waitForResponse((r) => /\/ics\/[^/]+\.ics$/.test(new URL(r.url()).pathname));
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  const name = decodeURIComponent(new URL(res.url()).pathname.split("/").pop());
  return { url: res.url(), name, body: null };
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
  userAgent,
  browserName,
  baseURL,
}) => {
  test.skip(!/iPhone/.test(userAgent || ""), "the iPhone projects (an iPhone user agent)");
  expect(await page.evaluate(() => navigator.userAgent)).toContain("iPhone");
  const { cal, id, sheet } = await firstCal(page);
  await expect(cal).toHaveText("In meinen Kalender");
  const before = page.url();
  const requests = icsRequests(page);
  const opened = calendarFile(page, browserName);
  await cal.click();
  const file = await opened;
  // The real file next to the page, not a blob: the URL the calendar sheet gets.
  expect(file.url).toBe(new URL(`ics/${id}.ics`, baseURL).href);
  expect(file.name).toBe(`${id}.ics`);
  if (file.body !== null) expect(file.body).toContain(`UID:${id}@jahgenda`);
  expect(requests).toEqual([new URL(`ics/${id}.ics`, baseURL).href]);
  await expect(sheet.locator(".toast")).toHaveText("Gespeichert"); // the toast inside the sheet
  // Nothing navigated away: same address, the sheet still open and still answering taps.
  expect(page.url()).toBe(before);
  await expect(sheet).toBeVisible();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // the list as it was
  const again = calendarFile(page, browserName);
  await cal.click();
  expect((await again).url).toBe(new URL(`ics/${id}.ics`, baseURL).href);
});

test("on an iPhone without network the calendar action falls back to the blob", async ({
  page,
  userAgent,
  context,
}) => {
  test.skip(!/iPhone/.test(userAgent || ""), "the iPhone projects (an iPhone user agent)");
  const { cal, id, sheet } = await firstCal(page);
  const requests = icsRequests(page);
  await context.setOffline(true);
  const download = page.waitForEvent("download");
  await cal.click();
  const file = await download;
  expect(file.url()).toMatch(/^blob:/);
  expect(file.suggestedFilename()).toBe(`${id}.ics`);
  expect(requests).toEqual([]);
  await expect(sheet.locator(".toast")).toHaveText("Gespeichert");
  await context.setOffline(false);
});

test("on a Windows or Android device «In meinen Kalender» is the Google Calendar page in a new tab", async ({
  page,
  userAgent,
}) => {
  test.skip(/iPhone|iPad|Macintosh/.test(userAgent || ""), "Desktop Chrome (Windows) and Android 360");
  expect(await page.evaluate(() => navigator.userAgent)).toMatch(/Windows|Android/);
  const { cal } = await firstCal(page);
  await expect(cal).toHaveText(/^In meinen Kalender/);
  await expect(cal).toHaveAccessibleName("In meinen Kalender (öffnet externe Seite)");
  await expect(cal).toHaveAttribute("href", /^https:\/\/calendar\.google\.com\/calendar\//);
  await expect(cal).toHaveAttribute("href", /text=Roots\+Night|text=Roots%20Night/);
  await expect(cal).toHaveAttribute("target", "_blank");
  const requests = icsRequests(page);
  // The new tab: answered here (context.route reaches popups), so the test never goes out to Google.
  await page.context().route("https://calendar.google.com/**", (route) => route.fulfill({ body: "ok" }));
  const popup = page.waitForEvent("popup");
  await cal.click();
  expect((await popup).url()).toMatch(/^https:\/\/calendar\.google\.com\/calendar\//);
  expect(requests).toEqual([]);
});

test.describe("on a Mac", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  });

  test("«In meinen Kalender» downloads the page's own .ics (blob) for the Mac's calendar", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the Desktop Chrome project, with a Mac user agent");
    const { cal, id, sheet } = await firstCal(page);
    expect(await cal.evaluate((e) => e.tagName)).toBe("BUTTON");
    const requests = icsRequests(page);
    const download = page.waitForEvent("download");
    await cal.click();
    const file = await download;
    expect(file.url()).toMatch(/^blob:/);
    expect(file.suggestedFilename()).toBe(`${id}.ics`);
    expect(requests).toEqual([]);
    await expect(sheet.locator(".toast")).toHaveText("Gespeichert");
  });
});

test("on an iPhone a per-show file that is gone leads straight back to the list", async ({
  page,
  userAgent,
  browserName,
  baseURL,
}) => {
  test.skip(!/iPhone/.test(userAgent || ""), "the iPhone projects (an iPhone user agent)");
  const row = await firstCal(page);
  const gone = (route) => route.fulfill({ status: 404, contentType: "text/html", body: NOT_FOUND });
  await page.route(`**/ics/${row.id}.ics`, gone);
  await tapAndComeBack(page, row, baseURL);
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // the list as it was
  // Still usable: once the file is there again, the same button in the sheet, opened again, opens it.
  await page.unroute(`**/ics/${row.id}.ics`, gone);
  const opened = calendarFile(page, browserName);
  await (await firstCal(page)).cal.click();
  expect((await opened).url).toBe(new URL(`ics/${row.id}.ics`, baseURL).href);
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
      userAgent,
      browserName,
      baseURL,
    }) => {
      test.skip(!/iPhone/.test(userAgent || ""), "the iPhone projects (an iPhone user agent)");
      // Playwright's WebKit answers a routed request itself, before the worker sees it: the worker's
      // way-back page cannot be reached there (the 404 page's way back is the test above; a device check).
      test.skip(browserName === "webkit", "the worker behind a routed request: Chromium only");
      await page.evaluate(() => navigator.serviceWorker.ready);
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 })
        .toBe(true);
      const row = await firstCal(page);
      // context.route: the worker's own fetch of the file (page.route never sees what a worker handles).
      await context.route(`**/ics/${row.id}.ics`, answer);
      await tapAndComeBack(page, row, baseURL);
    });
  }
});
