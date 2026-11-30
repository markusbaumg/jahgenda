// Renders the redesign mocks (design/redesign/README.md) from mock.html and the repo's data/shows.json:
//   node design/redesign/kit/shoot.cjs /tmp/jah-raw && python3 design/redesign/kit/optimise.py /tmp/jah-raw design/redesign
// Playwright comes from e2e/node_modules (cd e2e && npm ci) or from $PLAYWRIGHT (a path to the package);
// ONLY=<regex> renders a subset, DPR=<n> changes the pixel density (default 2).
// The mock is a picture of the target in the redesign plan, not the app; it needs the network for Leaflet + OSM
// tiles, and its «today» is fixed at Mon 30 Nov 2026 (mock.html TODAY), the day the set was rendered.
const fs = require("fs");
const os = require("os");
const path = require("path");
const KIT = __dirname;
const REPO = process.env.JAH_REPO || path.resolve(KIT, "../../..");
const { chromium } = require(process.env.PLAYWRIGHT || path.join(REPO, "e2e/node_modules/playwright"));
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), "jahgenda-mocks"));
const DPR = Number(process.env.DPR || 2);
const read = (f) => JSON.parse(fs.readFileSync(path.join(REPO, f), "utf8"));
const shows = read("data/shows.json");
const JAH = { shows: shows.shows, updated: shows.updated, genres: read("data/genres.json").genres };
const IMG = path.join(REPO, "public/img/");
const STALE = "2026-11-26T06:16:00+01:00";

// [tag, viewport, mobile, lang, os, [state, extra query]…]
const RUNS = [
  ["p390", { width: 390, height: 844 }, true, "de", "ios", [
    ["list"], ["scrolled"], ["end"], ["stale", `stamp=${STALE}`], ["filtered"], ["wann"], ["wo"], ["was"], ["detail"],
    ["plan"], ["planempty", "mode=app"], ["cal"], ["map"], ["info"], ["info-end"],
    ["install", "mode=safari"], ["toast", "mode=safari"], ["inapp", "mode=inapp"],
  ]],
  ["p360", { width: 360, height: 780 }, true, "de", "android", [
    ["list"], ["filtered3"], ["was"], ["detail-noticket"], ["plan"], ["android"], ["inapp-android", "mode=inapp"],
  ]],
  ["en390", { width: 390, height: 844 }, true, "en", "ios", [
    ["list"], ["wann"], ["wo"], ["detail-planned"], ["plan"], ["info"], ["install", "mode=safari"], ["toast", "mode=safari"],
  ]],
  ["d1280", { width: 1280, height: 800 }, false, "de", "desktop", [["list"], ["detail-party"], ["cal"], ["plan"]]],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  for (const [tag, viewport, mobile, lang, os, states] of RUNS) {
    const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: DPR, locale: lang === "en" ? "en-GB" : "de-CH" });
    await ctx.addInitScript((data) => { window.JAH = data; }, JAH);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => {
      console.error("PAGE ERROR", tag, e.message);
      process.exitCode = 1;
    });
    for (const [state, extra = ""] of states) {
      const name = `${tag}-${state}`;
      if (only && !only.test(name)) continue;
      const q = new URLSearchParams(`s=${state}&lang=${lang}&os=${os}&${extra}`);
      q.set("img", "file://" + IMG);
      await page.goto("file://" + path.join(KIT, "mock.html") + "?" + q);
      await page.evaluate(() => window.__ready);
      await page.waitForTimeout(state === "map" ? 600 : 150);
      const m = await page.evaluate(() => {
        const rows = [...document.querySelectorAll(".row")].filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight - 90; });
        const first = document.querySelector(".row");
        return { overflow: document.documentElement.scrollWidth > innerWidth, rowsOnScreen: rows.length, firstRowTop: first ? Math.round(first.getBoundingClientRect().top) : null };
      });
      if (m.overflow) {
        console.log("OVERFLOW", name);
        process.exitCode = 1;
      }
      console.log(name, JSON.stringify(m));
      await page.screenshot({ path: path.join(OUT, name + ".png") });
    }
    await ctx.close();
  }
  await browser.close();
})();
