// The service worker: the agenda is readable offline right after the first visit, and the
// «Aktualisieren» toast really reloads the page. The PWA store (src/stores/pwa.svelte.js) unregisters the worker on 127.0.0.1/localhost,
// so these tests visit the same server as jah.localhost (Chromium resolves *.localhost to loopback).
// Also the resume (plan S2): an installed app that comes back after more than an hour fetches the shows again.
const { test, expect, NOW, useFixture, fixtureShows, show, plusDays, openInfo } = require("./helpers");

const HOST = `http://jah.localhost:${Number(process.env.E2E_PORT) || 4173}/`; // the preview port (playwright.config.js)
test.use({ serviceWorkers: "allow", baseURL: HOST });

// A fresh document loaded by a reload, after the page marked itself (waiting for «a navigation» is not
// enough: WebKit reports a same-document step first and reloads right after).
async function reloaded(page) {
  await expect
    .poll(
      () =>
        page
          .evaluate(() => !window.__beforeUpdate && performance.getEntriesByType("navigation")[0]?.type)
          .catch(() => false),
      { timeout: 15_000 },
    )
    .toBe("reload");
}

// A returning visitor: the page is loaded under the worker (a first visit never takes a new version, see
// pwa.svelte.js), the way every update reaches a phone.
async function returning(page) {
  await workerReady(page);
  await page.reload();
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

async function workerReady(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The data precache runs in install(); wait until shows.json is in the data cache.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const c = await caches.open("jahgenda-data");
          return Boolean(await c.match("data/shows.json"));
        }),
      { timeout: 15_000 },
    )
    .toBe(true);
}

test("after the first visit the agenda loads offline, with the real date above the list", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  const online = await page.locator("#list .show").count();
  test.skip(online === 0, "no upcoming shows in data/shows.json today");
  await workerReady(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#list .show").first()).toBeVisible();
  expect(await page.locator("#list .show").count()).toBe(online);
  // A15: «Offline – Stand vom Do 26. Nov.» – the date of the copy, never «gestern» – above the first month,
  // and the same words in the footer bar.
  const note = page.locator("#stamp-note");
  await expect(note).toHaveText(/^Offline – Stand vom \S+ \d{1,2}\. \S+$/);
  await expect(note).not.toHaveText(/gestern|heute/);
  await expect(page.locator("#updated")).toHaveText((await note.textContent()) || "");
  const line = await note.boundingBox();
  const month = await page.locator("#list h2.month").first().boundingBox();
  expect(line.y + line.height).toBeLessThanOrEqual(month.y);
  await context.setOffline(false);
});

test("«Aktualisieren» after a new worker installs reloads the page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  await returning(page);
  // The visitor is using the page (a key press counts), so the new version waits for the toast.
  await page.keyboard.press("Shift");

  // A deploy: the browser treats a worker registered under a new script URL (same scope) as a new
  // version – it installs it and the PWA store gets its updatefound event, like after a real deploy.
  await page.evaluate(() => navigator.serviceWorker.register("sw.js?e2e=two"));
  // By its text, not by .toast: the (hidden) toasts of Mein Plan and the show sheet share the class.
  const toast = page.getByText("Neue Version von Jahgenda");
  await expect(toast).toBeVisible({ timeout: 15_000 });
  await expect(toast).toContainText("Neue Version");
  // The page before the tap is marked; the one after is a fresh document loaded by a reload. (Waiting for
  // «a navigation» is not enough: WebKit reports a same-document step first and reloads right after.)
  await page.evaluate(() => (window.__beforeUpdate = true));
  await toast.locator("button").click();
  await reloaded(page);
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  // (The reloaded page registers plain sw.js again – for the browser yet another version, so a second
  // toast may follow; that is the test set-up, not the page.)
});

// Owner, 1.12.2026: «make sure it automatically applies … so it's always refreshed». A page nobody has
// touched yet takes a new version by itself; a page in use takes it the moment it goes to the background.
test("a new version applies by itself on a page nobody has touched yet: no toast, one reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  await returning(page);
  await page.evaluate(() => (window.__beforeUpdate = true));
  await page.evaluate(() => navigator.serviceWorker.register("sw.js?e2e=auto"));
  await reloaded(page);
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
});

test("a version the toast offers applies as soon as the page goes to the background", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  await returning(page);
  await page.keyboard.press("Shift");
  await page.evaluate(() => navigator.serviceWorker.register("sw.js?e2e=hidden"));
  await expect(page.getByText("Neue Version von Jahgenda")).toBeVisible({ timeout: 15_000 });
  // The app goes to the background (another app, the home screen, another tab).
  await page.evaluate(() => {
    window.__beforeUpdate = true;
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await reloaded(page);
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
});

// Owner, 1.12.2026: «I don't have a refresh button» – the installed app has no reload control. «Neu laden»
// in the Info sheet takes a version that waits, or else reloads the page (fresh data, same app).
test("«Neu laden» in the Info sheet takes a waiting version, or else just reloads", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
  await returning(page);
  await page.keyboard.press("Shift");

  // Nothing new: a plain reload.
  let info = await openInfo(page);
  await page.evaluate(() => (window.__beforeUpdate = true));
  await info.getByRole("button", { name: "Neu laden" }).click();
  await reloaded(page);
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();

  // A version waits (the visitor is busy, so the toast offers it): «Neu laden» applies it.
  await page.keyboard.press("Shift");
  await page.evaluate(() => navigator.serviceWorker.register("sw.js?e2e=refresh"));
  await expect(page.getByText("Neue Version von Jahgenda")).toBeVisible({ timeout: 15_000 });
  info = await openInfo(page);
  await page.evaluate(() => (window.__beforeUpdate = true));
  await info.getByRole("button", { name: "Neu laden" }).click();
  await reloaded(page);
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
});

test("a first visit never reloads itself while its own worker installs and takes over", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => (window.__firstPage = true));
  await workerReady(page);
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.waitForTimeout(4000); // longer than the 3 s fallback reload of applyUpdate
  expect(await page.evaluate(() => window.__firstPage === true)).toBe(true);
});

test("the owners' console is never served from the worker's cache: a new deploy shows on reload", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await workerReady(page);
  await page.goto("mischpult.html");
  await expect(page).toHaveTitle("Mischpult · Jahgenda");
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  // A Mischpult-only deploy: the server now answers with a changed page. The precache list (and so the
  // worker) stays the same, so only a worker that leaves the console to the network shows the new copy.
  await context.route("**/mischpult.html", async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(
      "<title>Mischpult · Jahgenda</title>",
      "<title>Mischpult neu</title>",
    );
    await route.fulfill({ response: res, body });
  });
  await page.reload();
  await expect(page).toHaveTitle("Mischpult neu");
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys()) {
      for (const req of await (await caches.open(key)).keys()) urls.push(req.url);
    }
    return urls.filter((u) => u.includes("mischpult"));
  });
  expect(cached).toEqual([]);
});

// The installed app is rarely reloaded: a resume (visibilitychange) more than an hour after the last good
// load fetches data/shows.json again, quietly – the rows stay while it runs. The fixture and a fake clock;
// no worker in the way of the request count.
test.describe("resume", () => {
  test.use({ serviceWorkers: "block" });

  async function start(page) {
    const hits = { n: 0, hold: null, next: null };
    await useFixture(page);
    // Registered after the fixture, so it runs first: count, optionally hold the answer and answer with
    // newer data, else fall back to the fixture.
    await page.route("**/data/shows.json", async (route) => {
      hits.n += 1;
      if (hits.hold) await hits.hold;
      if (hits.next) await route.fulfill({ json: hits.next });
      else await route.fallback();
    });
    // useFixture set the page's clock to noon of the fixed «today» (helpers.js): two hours on are still
    // that day, whenever the suite runs.
    await page.goto("/");
    await expect(page.locator("#list .show").first()).toBeVisible();
    expect(hits.n).toBe(1);
    return hits;
  }
  // The tab or the app comes back to the front.
  const resume = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  test("after 10 minutes nothing is fetched", async ({ page }) => {
    const hits = await start(page);
    await page.clock.fastForward("10:00");
    await resume(page);
    await page.waitForTimeout(500);
    expect(hits.n).toBe(1);
  });

  test("after 2 hours the shows are fetched again, and the rows stay meanwhile", async ({ page }) => {
    const hits = await start(page);
    const rows = await page.locator("#list .show").count();
    let release;
    hits.hold = new Promise((r) => (release = r));
    // The new data has one show more.
    const fresh = show(plusDays(1), "Fresh Riddim", "Dachstock", ["reggae"]);
    const updated = new Date(NOW.getTime() + 2 * 3600e3).toISOString(); // the page's clock after the 2 h
    hits.next = { updated, source: "scraper", shows: [...fixtureShows(), fresh] };
    await page.clock.fastForward("02:00:00");
    await resume(page);
    await expect.poll(() => hits.n).toBe(2);
    // The request is still open: no skeleton, the rows are still there.
    await expect(page.locator("#list .show")).toHaveCount(rows);
    await expect(page.locator("#status")).toBeHidden();
    release();
    await expect(page.locator("#list .show")).toHaveCount(rows + 1);
    await expect(page.locator("#updated")).toHaveText(/^Aktualisiert /);
    // A second resume right after the new load fetches nothing.
    await page.waitForTimeout(300);
    await resume(page);
    await page.waitForTimeout(500);
    expect(hits.n).toBe(2);
  });
});
