// The privacy page (datenschutz.html, Datenschutz 2026-12-01) and what it promises. A list visitor contacts no
// host but the page's own – no preconnect, no font, no script from elsewhere – until the Karte opens; the
// page is linked from the Info sheet and the list end in the page's language, shows one language at a time
// (#fr, #en; a CSS switch), reads without JavaScript, passes axe, fits at 200 % text, and loads offline once
// the service worker has precached it.
const {
  test,
  expect,
  useFixture,
  openList,
  tab,
  openInfo,
  openShow,
  scrollToEnd,
  axe,
  clippedAtRight,
  watchErrors,
} = require("./helpers");

// Every host the page sends a request to (http and https; data: and blob: have none).
function recordHosts(page) {
  const hosts = new Set();
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol === "http:" || url.protocol === "https:") hosts.add(url.host);
  });
  return hosts;
}
// Resource hints in the document that point at another origin (a preconnect opens a connection without any
// request, so the request log alone would not see it).
const foreignHints = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("link[rel]")]
      .filter((l) => /\b(preconnect|dns-prefetch|prefetch|preload|modulepreload)\b/.test(l.rel))
      .map((l) => l.href)
      .filter((href) => new URL(href, location.href).origin !== location.origin),
  );

test("a list visitor contacts no host but the page's own – until the Karte opens", async ({
  page,
  baseURL,
}) => {
  const own = new URL(baseURL).host;
  const hosts = recordHosts(page);
  await useFixture(page);
  await openList(page);
  expect(await foreignHints(page)).toEqual([]);
  // The whole list, a show sheet, the Info sheet (its photo, the feeds), Kalender and Mein Plan.
  await scrollToEnd(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const sheet = await openShow(page, 0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  const info = await openInfo(page);
  await expect(info.locator(".about-photo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(info).toBeHidden();
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar")).toBeVisible();
  await tab(page, "plan").click();
  await expect(page.locator("#plan-title")).toBeVisible();
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  expect(
    [...hosts].filter((h) => h !== own),
    "hosts contacted before the map",
  ).toEqual([]);
  expect(await foreignHints(page)).toEqual([]);

  // The Karte: now the page reaches out for Leaflet (whether the net answers or not).
  await tab(page, "map").click();
  await expect.poll(() => [...hosts]).toContain("unpkg.com");
});

test("the Info sheet and the list end link the privacy page in the page's language", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  let info = await openInfo(page);
  const link = info.locator('a[data-info="privacy"]');
  await expect(info.locator(".info-privacy")).toHaveText(
    "Keine Cookies, kein Tracking: Jahgenda sammelt nichts über dich. Datenschutz ›",
  );
  await expect(link).toHaveAttribute("href", "datenschutz.html");
  await expect(link).toHaveAccessibleName("Datenschutz");
  // In French the link leads to the French text.
  await info.locator('.lang-switch [data-lang="fr"]').click();
  await expect(link).toHaveAttribute("href", "datenschutz.html#fr");
  await expect(link).toHaveAccessibleName("Protection des données");
  await link.click();
  await expect(page).toHaveURL(/\/datenschutz\.html#fr$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Protection des données");
  await expect(page.locator("#de")).toBeHidden();
  // «Retour à l'agenda»: the agenda in French.
  await page.locator("#fr .pv-back a").click();
  await expect(page).toHaveURL(/\/\?lang=fr(#|$)/);
  await expect(page.locator("#list .show").first()).toBeVisible();
  // The list end: «À propos · Contact ›» and «Protection des données ›» side by side.
  await scrollToEnd(page);
  const end = page.locator("#foot");
  const about = end.locator(".end-info");
  const privacy = end.getByRole("link", { name: "Protection des données" });
  await expect(privacy).toHaveAttribute("href", "datenschutz.html#fr");
  await expect(privacy).toBeVisible();
  await expect(about.locator("xpath=..")).toHaveClass(/end-links/);
  await expect(privacy.locator("xpath=..")).toHaveClass(/end-links/);
  // Each is a 44 px target.
  for (const el of [about, privacy]) expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  // English.
  info = await openInfo(page);
  await info.locator('.lang-switch [data-lang="en"]').click();
  await expect(link).toHaveAttribute("href", "datenschutz.html#en");
  await page.keyboard.press("Escape");
  await expect(end.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "datenschutz.html#en");
});

const TEXTS = {
  de: {
    title: "Datenschutz",
    names: "Markus Baumgartner und Seraina Wieckert",
    date: "Stand: 1. Dezember 2026",
  },
  fr: {
    title: "Protection des données",
    names: "Markus Baumgartner et Seraina Wieckert",
    date: "Version du 1er décembre 2026",
  },
  en: {
    title: "Privacy",
    names: "Markus Baumgartner and Seraina Wieckert",
    date: "Last updated: 1 December 2026",
  },
};

for (const [lang, want] of Object.entries(TEXTS)) {
  test(`the privacy page in ${lang}: one language, its lang, axe, nothing past the edge, no other host`, async ({
    page,
    baseURL,
  }) => {
    const own = new URL(baseURL).host;
    const hosts = recordHosts(page);
    const errors = watchErrors(page, baseURL);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`datenschutz.html${lang === "de" ? "" : `#${lang}`}`);
    const article = page.locator(`article#${lang}`);
    await expect(article).toBeVisible();
    await expect(article).toHaveAttribute("lang", { de: "de-CH", fr: "fr-CH", en: "en-GB" }[lang]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(want.title);
    for (const other of Object.keys(TEXTS).filter((l) => l !== lang))
      await expect(page.locator(`article#${other}`)).toBeHidden();
    await expect(article).toContainText(want.names);
    await expect(article.locator(".pv-stand")).toHaveText(want.date);
    await expect(article.getByRole("link", { name: "info@jahgenda.ch" }).first()).toHaveAttribute(
      "href",
      "mailto:info@jahgenda.ch",
    );
    expect(await article.locator("h2").count()).toBeGreaterThanOrEqual(6);
    // The site's look: the tokens' background, the display face on the title, the gold of the language on screen.
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      "rgb(20, 17, 14)",
    );
    expect(await article.locator("h1").evaluate((h) => getComputedStyle(h).fontFamily)).toMatch(/JahDisplay/);
    await expect(page.locator(`.pv-langs [data-lang="${lang}"]`)).toHaveCSS("color", "rgb(242, 182, 50)");
    // The jump to the article keeps the page at its top (the lockup and the language links in view).
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await clippedAtRight(page)).toEqual([]);
    await axe(page, `datenschutz.html (${lang})`);
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    expect([...hosts].filter((h) => h !== own)).toEqual([]);
    expect(await foreignHints(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the privacy page's language links switch the text in place", async ({ page }) => {
  await page.goto("datenschutz.html");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Datenschutz");
  await page.locator('.pv-langs [data-lang="en"]').click();
  await expect(page).toHaveURL(/#en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await page.locator('.pv-langs [data-lang="fr"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Protection des données");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  // The lockup leads back to the agenda.
  await page.locator(".pv-brand").click();
  await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the privacy page reads without JavaScript, in every language", async ({ page }) => {
    await page.goto("datenschutz.html#en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
    await expect(page.locator("article#de")).toBeHidden();
    await expect(page.locator("article#en")).toContainText("Markus Baumgartner and Seraina Wieckert");
    await page.locator('.pv-langs [data-lang="de"]').click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Datenschutz");
    await expect(page.locator("article#de")).toContainText("tile.openstreetmap.org");
  });
});

// Offline: the service worker precaches the page with its stylesheet (vite.config.js globPatterns). The PWA
// store unregisters the worker on 127.0.0.1, so this visits the same server as jah.localhost (pwa.spec.js).
test.describe("offline, after a visit", () => {
  const HOST = `http://jah.localhost:${Number(process.env.E2E_PORT) || 4173}/`;
  test.use({ serviceWorkers: "allow", baseURL: HOST });

  test("the privacy page is precached and loads offline, styled", async ({ page, context }) => {
    await page.goto("/");
    await expect(page.locator("#list .show, #status .big").first()).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const keys = (await caches.keys()).filter((k) => k.startsWith("jahgenda-shell-"));
            for (const k of keys) if (await (await caches.open(k)).match("datenschutz.html")) return true;
            return false;
          }),
        { timeout: 15_000 },
      )
      .toBe(true);
    await context.setOffline(true);
    await page.goto("datenschutz.html#en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      "rgb(20, 17, 14)",
    );
    await expect(page.locator("article#de")).toBeHidden(); // the stylesheet came too
    await context.setOffline(false);
  });
});
