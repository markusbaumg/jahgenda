// The first paint (#99): index.html carries a boot shell (#boot – the header, the filter line's room and the
// loading skeleton) that paints as soon as the page itself is in, and src/main.js swaps it for the app in
// the task that mounts it. Checked here:
// - the hand-over moves nothing: every part of the boot shell sits where the app draws the same part, in
//   every project (desktop, phones, 200 % text) and language, with the same slogan and words;
// - the shows are fetched once, the boot shell's early requests handed to the app;
// - on Slow 3G with an empty cache (Chromium, CDP) the header is on screen within 1.5 s, the shows are
//   requested before the bundle is in, and nothing shifts until the first row is there.
const { test, expect, useFixture } = require("./helpers");

// The parts compared, each the first match inside #boot and inside #app.
const PARTS = [
  ".logo-mark",
  ".wordmark",
  ".tag",
  ".slogan",
  ".head-acts",
  ".filters",
  ".fl-controls",
  ".fl-btn.on",
  ".sk-strip",
  ".sk-row",
  ".skeleton .day:last-child .sk-row",
];

// The boxes (and the words) of the parts under `root`. (The top stripe is outside both: one element, there
// from the first paint on – it is not swapped.)
const frame = (page, root) =>
  page.evaluate(
    ([root, parts]) => {
      const pick = (sel) => document.querySelector(`${root} ${sel}`);
      const out = {};
      for (const sel of parts) {
        const el = pick(sel);
        if (!el) {
          out[sel] = null;
          continue;
        }
        const r = el.getBoundingClientRect();
        out[sel] = [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 2) / 2);
      }
      const text = (sel) => (pick(sel)?.textContent || "").replace(/\s+/g, " ").trim();
      out.slogan = text(".slogan");
      // The tagline's words (the app's spoken copy for screen readers aside): «… Ska», then the country.
      const words = [...(pick(".tag")?.children || [])]
        .filter((el) => !el.matches(".tri-dots, .sr"))
        .map((el) => el.textContent.trim());
      out.tag = words.join(" ");
      out.country = words[words.length - 1] || "";
      out.when = text(".fl-btn:nth-child(2) .fl-val");
      out.what = text(".fl-btn.on .fl-val");
      return out;
    },
    [root, PARTS],
  );

// The display face in (WebKit's document.fonts.ready waits for the whole load, held back here).
const faceLoaded = (page) =>
  page.waitForFunction(() =>
    [...document.fonts].some((f) => f.family.replace(/"/g, "") === "JahDisplay" && f.status === "loaded"),
  );

// Load the page with the bundle held back: the boot shell's frame, then the app's first frame (the shows
// still loading, so its skeleton is up). Returns both and how often shows.json was asked for.
async function handOver(page, url = "/") {
  await useFixture(page);
  let releaseJs, releaseData;
  const js = new Promise((r) => (releaseJs = r));
  const data = new Promise((r) => (releaseData = r));
  let asked = 0;
  await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
    await js;
    await route.continue();
  });
  await page.route("**/data/shows.json", async (route) => {
    asked++;
    await data;
    await route.fallback();
  });
  await page.goto(url, { waitUntil: "commit" });
  await expect(page.locator("#boot .logo-mark")).toBeVisible();
  await expect(page.locator("#app")).toBeEmpty(); // the bundle is not in yet
  await faceLoaded(page);
  const boot = await frame(page, "#boot");
  releaseJs();
  await expect(page.locator("#app header .logo-mark")).toBeVisible();
  await expect(page.locator("#boot")).toHaveCount(0);
  await expect(page.locator("#app .skeleton")).toBeVisible();
  const app = await frame(page, "#app");
  releaseData();
  await expect(page.locator("#list .show").first()).toBeVisible();
  return { boot, app, asked };
}

test("the boot shell is the app's first frame: the hand-over moves nothing", async ({ page }) => {
  const { boot, app, asked } = await handOver(page);
  for (const sel of PARTS) expect(boot[sel], `${sel} in the boot shell`).not.toBeNull();
  expect(boot).toEqual(app);
  expect(boot.slogan).not.toBe("");
  expect(boot.country).toBe("Schweiz");
  // The boot shell's request is the app's: the shows are asked for once.
  expect(asked).toBe(1);
  // One stripe, one header, one skeleton: nothing of the boot shell is left.
  await expect(page.locator(".stripe:not(.bottom)")).toHaveCount(1);
  await expect(page.locator("#app .stripe:not(.bottom)")).toHaveCount(0);
  await expect(page.locator("h1")).toHaveCount(1);
});

// A link from a chat can carry a search or «Alle»: «Suche» then shows the term or its word, not the
// magnifier alone, and the boot shell draws a line of the same height. Its controls are unseen and keep the
// first-visit words, so only what is seen is compared: the line and everything under it.
for (const url of ["/#q=roots&art=concert,festival", "/#art=all"]) {
  test(`the hand-over moves nothing on a link: ${url}`, async ({ page }) => {
    const { boot, app } = await handOver(page, url);
    const seen = ({ [".fl-btn.on"]: _on, what: _what, ...rest }) => rest;
    expect(seen(boot)).toEqual(seen(app));
  });
}

// The words follow the language the app picks: ?lang=, the saved choice, the browser's. Two projects are
// enough here: a 390 px phone and the 375 px one at 200 % text (where longer words wrap first).
const LANG_PROJECTS = ["iPhone 13", "iPhone SE WebKit"];
for (const [name, setup, url, country] of [
  ["?lang=fr", null, "/?lang=fr", "Suisse"],
  ["the saved choice (en)", '"en"', "/", "Switzerland"],
]) {
  test(`the boot shell speaks the app's language: ${name}`, async ({ page }, testInfo) => {
    test.skip(!LANG_PROJECTS.includes(testInfo.project.name), "one phone and the 200 % phone");
    if (setup)
      await page.addInitScript((lang) => {
        try {
          localStorage.setItem("jahgenda.lang", lang);
        } catch {
          /* about:blank */
        }
      }, setup);
    const { boot, app } = await handOver(page, url);
    expect(boot.country).toBe(country);
    expect(boot).toEqual(app);
  });
}

test.describe("the browser's language", () => {
  test.use({ locale: "fr-CH" });
  test("the boot shell speaks the app's language: the browser's (fr-CH)", async ({ page }, testInfo) => {
    test.skip(!LANG_PROJECTS.includes(testInfo.project.name), "one phone and the 200 % phone");
    const { boot, app } = await handOver(page);
    expect(boot.country).toBe("Suisse");
    expect(boot.what).toBe("Concert · Festival");
    expect(boot).toEqual(app);
  });
});

// Slow 3G as the issue measured it: 400 kbit/s both ways, 400 ms round trip, the CPU 4× slower, an empty
// cache (a fresh context) and the real data. Before #99 the header came with the bundle at about 3 s.
const HEADER_BUDGET_MS = 1500;
test("Slow 3G, empty cache: the header is on screen within 1.5 s and nothing shifts", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "iPhone 13", "CDP throttling (Chromium), the 390 px phone");
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const m = (window.__firstPaint = { header: null, mark: null, row: null, cls: 0 });
    // Element Timing: when the text was painted. The attribute goes on before the first paint.
    new MutationObserver(() => {
      const word = document.querySelector("header .logo-word:not([elementtiming])");
      if (word && m.header == null) word.setAttribute("elementtiming", "header");
      const mark = document.querySelector("header .logo-mark:not([elementtiming])");
      if (mark && m.mark == null) mark.setAttribute("elementtiming", "mark");
      const row = document.querySelector("#list .row-title:not([elementtiming])");
      if (row && m.row == null) row.setAttribute("elementtiming", "row");
    }).observe(document, { childList: true, subtree: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (m[e.identifier] === null) m[e.identifier] = e.renderTime || e.loadTime;
      }
    }).observe({ type: "element", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) m.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50_000,
    uploadThroughput: 50_000,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => window.__firstPaint.row !== null, null, { timeout: 45_000 });
  await page.waitForTimeout(500); // a late shift after the first row (the display face, the stamp line)
  const m = await page.evaluate(() => {
    const res = performance.getEntriesByType("resource");
    const at = (re, key) => res.find((r) => re.test(r.name))?.[key];
    return {
      ...window.__firstPaint,
      showsAsked: at(/\/data\/shows\.json$/, "startTime"),
      bundleIn: at(/\/assets\/index-[^/]+\.js$/, "responseEnd"),
    };
  });
  testInfo.annotations.push({
    type: "first paint (Slow 3G, CPU 4x)",
    description: `header ${Math.round(m.header)} ms · mark ${Math.round(m.mark)} ms · first row ${Math.round(m.row)} ms · CLS ${m.cls.toFixed(4)}`,
  });
  expect(m.header, "the header's first paint").toBeLessThanOrEqual(HEADER_BUDGET_MS);
  // The logo mark with it, not a beat later (index.html preloads it next to the display face).
  expect(m.mark, "the logo mark's first paint").toBeLessThanOrEqual(HEADER_BUDGET_MS);
  // The shows are on their way before the bundle is in, not after it.
  expect(m.showsAsked).toBeLessThan(m.bundleIn);
  expect(m.cls).toBeLessThan(0.01);
});
