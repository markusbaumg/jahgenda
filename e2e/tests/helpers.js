// Shared helpers: the `test` every spec uses (with the text size of its project), a deterministic show
// fixture (served instead of data/shows.json, so no test depends on what the scraper found; dates relative to
// a fixed «today»), the page's clock set to that day, a console-error collector and the axe-core check.
const base = require("@playwright/test");
const { expect } = base;
const { default: AxeBuilder } = require("@axe-core/playwright");
const { typeOf, TYPES } = require("../../src/lib/types.js");

// Every spec takes `test` and `expect` from here. `textScale` is a project option (playwright.config.js): the
// «iPhone SE WebKit» project sets 2, and every page of its context is then at 200 % text from the first paint
// on – what a visitor with the largest browser text sees (A18). The style is a <style id="e2e-text-scale">,
// put in before the page's own code runs; a test that needs the default size removes it (textAt100).
const test = base.test.extend({
  textScale: [1, { option: true }],
  context: async ({ context, textScale }, use) => {
    if (textScale !== 1)
      await context.addInitScript((pct) => {
        const put = () => {
          if (document.getElementById("e2e-text-scale")) return true;
          const root = document.head || document.documentElement;
          if (!root) return false;
          const style = document.createElement("style");
          style.id = "e2e-text-scale";
          style.textContent = `html { font-size: ${pct}% }`;
          root.append(style);
          return true;
        };
        if (!put())
          new MutationObserver((_, observer) => put() && observer.disconnect()).observe(document, {
            childList: true,
            subtree: true,
          });
      }, textScale * 100);
    await use(context);
  },
});
// Back to the browser's default text size (a test that measures the 100 % layout on its own).
async function textAt100(page) {
  await page.evaluate(() => document.getElementById("e2e-text-scale")?.remove());
}

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// «Today» of every test that serves a fixture: one fixed day, and the page's clock starts on it
// (useClock), so a test sees the same week, month grid and month boundaries on whatever day it runs.
// With the real date, six calendar tests failed in the last days of a month (2026-10-29, 2026-11-30):
// a fixture show or today itself sat among the neighbouring month's days of the grid, and fewer than
// four days of the month were left to pick from. E2E_TODAY=YYYY-MM-DD runs the suite on another day;
// the tests hold on any (README «End-to-end tests»). The default is a plain Wednesday mid-month, so CI
// also runs the date-sensitive specs on two fixed edge days, a Saturday and a Sunday at a month's end
// (validate.yml): the weekend on today's row and the month boundaries stay covered.
const TODAY_ISO = process.env.E2E_TODAY || "2026-10-14";
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY_ISO))
  throw new Error(`E2E_TODAY must be YYYY-MM-DD, not «${TODAY_ISO}»`);
const [ty, tm, td] = TODAY_ISO.split("-").map(Number);
const TODAY = new Date(ty, tm - 1, td); // local midnight, like the page's own todayStart()
// The page's clock starts at noon: far from midnight, so no test runs into the next day.
const NOW = new Date(ty, tm - 1, td, 12);
// Calendar days, not 24-hour steps: a step across the switch to winter time stays on its day.
const plusDays = (n) => new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + n);
// A day in next month, so the Wann sheet always has a second month chip.
const nextMonth = (day) => new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, day);
// A month as the filter hash writes it (wann=YYYY-MM).
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

// Set the page's clock (Date, timers) to NOW before the first page load; time then runs on as usual.
// Once per page: the clock lives in the browser context and survives reloads and navigations.
const clocked = new WeakSet();
async function useClock(page) {
  if (clocked.has(page)) return;
  clocked.add(page);
  await page.clock.install({ time: NOW });
}

const VENUES = {
  Dachstock: { city: "Bern", canton: "BE", lat: 46.953, lon: 7.4407 },
  "Rote Fabrik": { city: "Zürich", canton: "ZH", lat: 47.3426, lon: 8.5364 },
  Kaufleuten: { city: "Zürich", canton: "ZH", lat: 47.3708, lon: 8.5376 },
  Schüür: { city: "Luzern", canton: "LU", lat: 47.0432, lon: 8.3146 },
  KIFF: { city: "Aarau", canton: "AG", lat: 47.3935, lon: 8.0548 },
};

function show(date, title, venue, genres, time = "20:30") {
  const v = VENUES[venue];
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: `${iso(date)}-${slug}-${v.city.toLowerCase().replace(/ü/g, "u")}`,
    date: iso(date),
    time,
    title,
    acts: [title],
    venue,
    city: v.city,
    canton: v.canton,
    lat: v.lat,
    lon: v.lon,
    url: "https://example.org/event",
    source_url: "https://example.org/agenda",
    genres,
  };
}

// 6 upcoming shows (ZH 3, BE 2, LU 1; exactly one today; two in next month) + 1 past show (AG).
// Types (src/lib/types.js): «Dub Station» is a soundsystem (its genre), the rest concerts. Styles: Reggae 3
// (Roots Night, Rocksteady Social, Next Month Reggae), Dub 1, Ska 3 (rocksteady is Ska).
// A first visit shows Konzert + Festival only (owner, 2026-12-01: DEFAULT_ART): 5 of the 6, «Dub Station»
// is left out (FIXTURE.byDefault, perRegionByDefault) – one tap away in Was, or «Zeigen» at the list end.
function fixtureShows() {
  return [
    show(plusDays(-5), "Vergangene Show", "KIFF", ["dancehall"]),
    show(plusDays(0), "Roots Night", "Dachstock", ["reggae", "roots"]),
    show(plusDays(3), "Dub Station", "Rote Fabrik", ["dub", "soundsystem"], "22:00"),
    show(plusDays(10), "Ska Fiesta", "Schüür", ["ska"]),
    show(plusDays(12), "Rocksteady Social", "Kaufleuten", ["rocksteady", "reggae"]),
    show(nextMonth(9), "Next Month Reggae", "Dachstock", ["reggae"]),
    show(nextMonth(14), "Next Month Ska", "Rote Fabrik", ["ska"]),
  ];
}
const FIXTURE = {
  upcoming: 6,
  // Under the first visit's Art (Konzert + Festival): all but «Dub Station».
  byDefault: 5,
  perRegionByDefault: { zuerich: 2, bern: 2, basel: 0, zentral: 1, ost: 0, romandie: 0, tessin: 0 },
  // The Wo sheet's regions (PLAN §5.3): Zürich, Bern & Solothurn, Zentralschweiz; the rest have none.
  perRegion: { zuerich: 3, bern: 2, basel: 0, zentral: 1, ost: 0, romandie: 0, tessin: 0 },
  perType: { concert: 5, soundsystem: 1, party: 0, festival: 0 },
  perStyle: { reggae: 3, dub: 1, ska: 3 },
  ska: 3,
  // The month of «Next Month Reggae» as the hash writes it (wann=YYYY-MM).
  nextMonthKey: monthKey(nextMonth(9)),
};

// --- The filters a page starts with (owner, 2026-12-01) ------------------------------------------------
// The first visit's Art: Konzert + Festival; the hash of the plain list says so (it always names the Art).
const DEFAULT_ART = ["concert", "festival"];
const DEFAULT_HASH = "#art=concert,festival";
// Whether a show is listed under an Art (a list of types; [] = every type), by the page's own type rules.
const inArt =
  (art = DEFAULT_ART) =>
  (s) =>
    !art.length || art.includes(typeOf(s));
// The remembered Wo and Was in jahStore «filters» (public/store.js), as the page writes them.
const ALL_TYPES = { v: 1, wo: "", art: [], stil: "" }; // a visitor who chose «Alle» in Art
// Put a memory in place before the first load of the page – once per tab, so a reload reads what the page
// itself wrote since. `memory` is stored as JSON; a string goes in as it is (junk for the tolerance test).
async function rememberFilters(page, memory) {
  await page.addInitScript(
    (m) => {
      try {
        if (sessionStorage.getItem("e2e.filters")) return;
        sessionStorage.setItem("e2e.filters", "1");
        localStorage.setItem("jahgenda.filters", m);
      } catch {
        /* about:blank, private mode */
      }
    },
    typeof memory === "string" ? memory : JSON.stringify(memory),
  );
}
// What the page remembered (null: nothing).
const remembered = (page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("jahgenda.filters");
    return raw === null ? null : JSON.parse(raw);
  });

// Three more fixtures for the phone matrix (S11), each `shows` or `extra` for useFixture:
// - noShowThisMonth(): the base fixture's two shows of next month alone – none this month, past or coming,
//   on any E2E_TODAY. The list starts with next month, Kalender opens there, «Heute» is empty (PLAN §5.5:
//   never an empty month first).
// - oneOfEachType(): a concert, a soundsystem night, a party and a festival (PLAN §5.2, the title rules and
//   end_date), all after today and in no one's way – `extra` to the base fixture, or on their own.
// - PAST_PLANNED: Mein Plan with the base fixture's past show (going, as an old star wrote it) and one coming
//   show – seedPlan(page, PAST_PLANNED). The tab and its badge count only the coming one.
function noShowThisMonth() {
  return fixtureShows().filter((s) => s.title.startsWith("Next Month"));
}
function oneOfEachType() {
  const fest = nextMonth(20);
  return {
    concert: show(plusDays(4), "Mellow Mood Live", "Kaufleuten", ["reggae"]),
    soundsystem: show(plusDays(5), "King Shiloh Sound System", "Dachstock", ["dub"], "23:00"),
    party: show(plusDays(6), "Dancehall Mood Party", "Kaufleuten", ["dancehall"], "23:00"),
    festival: {
      ...show(fest, "Lake Ska Weekender", "Schüür", ["festival", "ska"], "14:00"),
      end_date: iso(nextMonth(22)),
      days: { [iso(fest)]: ["The Skatalites"], [iso(nextMonth(21))]: ["Dr. Ring-Ding"] },
    },
  };
}
const PAST_PLANNED = {
  [`${iso(plusDays(-5))}-vergangene-show-aarau`]: "going",
  [`${iso(plusDays(3))}-dub-station-zurich`]: "interested",
};

// GitHub Pages serves one calendar file per show next to the page, ics/<id>.ics (scripts/make_ics.py at
// deploy), as text/calendar: what «In meinen Kalender» opens on an iPhone. vite preview has none (its SPA fallback
// would answer index.html), so the fixture brings them along – one per fixture show, 404 for any other id.
const icsFile = (id) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    `UID:${id}@jahgenda`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

// Set the clock to TODAY and serve the fixture instead of the real data. The install sheet would open on its
// own after the first plan or the first show sheet closed on the phone projects (PLAN §5.6) and cover the
// page: the other specs start as after «Verstanden» (install.spec.js passes { install: true }). The «App» pill stays, so a spec can still open the sheet.
// `updated` stamps the data (default: NOW, the page's clock); `shows` replaces the base fixture (one of the
// fixtures above), `extra` adds shows to it for one test.
async function useFixture(page, { install = false, updated = NOW, shows = fixtureShows(), extra = [] } = {}) {
  await useClock(page);
  const all = [...shows, ...extra];
  await page.route("**/data/shows.json", (route) =>
    route.fulfill({
      json: { updated: updated.toISOString(), source: "scraper", shows: all },
    }),
  );
  await page.route("**/ics/*.ics", (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop().slice(0, -4));
    if (!all.some((s) => s.id === id)) return route.fulfill({ status: 404, body: "Not Found" });
    return route.fulfill({ contentType: "text/calendar", body: icsFile(id) });
  });
  if (install) return;
  await page.addInitScript(() => {
    try {
      localStorage.setItem("jahgenda.install", JSON.stringify({ auto: 0, last: 0, done: true }));
    } catch {
      /* private mode */
    }
  });
}

async function openList(page) {
  await page.goto("/");
  await expect(page.locator("#list .show").first()).toBeVisible();
}

// Collect uncaught exceptions and console errors. Failed loads of off-origin resources (OSM tiles,
// GitHub raw files on the owners' page) are not the page's fault and are ignored.
function watchErrors(page, origin) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const url = m.location().url || "";
    if (url && origin && !url.startsWith(origin)) return;
    errors.push(`console: ${m.text()}`);
  });
  return errors;
}

// The hidden status of the filter line (#results-live, role=status, A10): «2 Shows · Dieses Wochenende ·
// Bern & Solothurn · Konzert · Festival» after each change, «5 Shows, Filter zurückgesetzt» after a reset.
const results = (page) => page.locator("#results-live");
// The visible result line under the filter line, only while a filter is set: «2 Shows · … · Zurücksetzen».
const resultLine = (page) => page.locator("#results");

// The filter line (PLAN §3.1, S9): «Suche · Wann · Wo · Was». Wann, Wo and Was open a sheet each
// (dialog.sheet-when / -where / -what on the one Sheet.svelte); resolves with the sheet once it is open and
// its Back entry is written.
async function openFilter(page, which) {
  await page.locator(`#toggle-${which}`).click();
  const sheet = page.locator(`dialog.sheet-${which}`);
  await expect(sheet).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  // Where it rests: the slide-up is over (a measurement mid-way reads a box still moving).
  await sheet.evaluate((d) =>
    Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))),
  );
  return sheet;
}
// Wait until a filter sheet is gone and its Back entry with it (the choice is then on the entry below).
async function filterClosed(page, which) {
  await expect(page.locator(`dialog.sheet-${which}`)).toBeHidden();
  await expect.poll(() => page.evaluate(() => (history.state && history.state.overlay) || "")).toBe("");
}
// Wann and Wo: one tap chooses and closes the sheet. `value` is the hash's value ("" = Alle / Ganze Schweiz).
async function pickWann(page, value) {
  const sheet = await openFilter(page, "when");
  await sheet.locator(`[data-wann="${value}"]`).click();
  await filterClosed(page, "when");
}
async function pickWo(page, value) {
  const sheet = await openFilter(page, "where");
  await sheet.locator(`[data-wo="${value}"]`).click();
  await filterClosed(page, "where");
}
// Was: a chip applies at once; the gold «N Shows anzeigen» closes the sheet. { art, stil }: stil one style
// ("" = Alle); art the set of types to end up with – a list, one type, or "" / [] for «Alle» – reached by
// tapping the type chips that differ (they toggle since 2026-12-01).
async function pickWas(page, choice) {
  const sheet = await openFilter(page, "what");
  for (const [key, value] of Object.entries(choice)) {
    if (key === "art") {
      await setArt(sheet, value);
      continue;
    }
    const chip = sheet.locator(`[data-was="${key}"][data-value="${value}"]`);
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  }
  await sheet.locator(".was-show").click();
  await filterClosed(page, "what");
}
async function setArt(sheet, value) {
  const want = Array.isArray(value) ? value : value ? [value] : [];
  const chip = (v) => sheet.locator(`[data-was="art"][data-value="${v}"]`);
  if (!want.length) {
    await chip("").click();
    await expect(chip("")).toHaveAttribute("aria-pressed", "true");
    return;
  }
  for (const type of TYPES) {
    const on = (await chip(type).getAttribute("aria-pressed")) === "true";
    if (on === want.includes(type)) continue;
    await chip(type).click();
    await expect(chip(type)).toHaveAttribute("aria-pressed", String(!on));
  }
  await expect(chip("")).toHaveAttribute("aria-pressed", "false");
}
// «Suche»: the line becomes the field; Enter puts the search in and closes the keyboard (the field goes).
async function search(page, text) {
  await page.locator("#search-open").click();
  await expect(page.locator("#q")).toBeFocused();
  await page.locator("#q").fill(text);
  await page.keyboard.press("Enter");
  await expect(page.locator("#q")).toBeHidden();
}

// The tab bar (PLAN S7): Liste · Karte · Kalender · Mein Plan, fixed at the bottom. A tab is a button with
// data-tab; the active one carries aria-current="page".
const tab = (page, name) => page.locator(`#tabbar [data-tab="${name}"]`);
// The Info sheet (About, feeds, contact, language, stamp) from «ⓘ Info» in the header; resolves once it is
// open and its history entry is written (that happens once the opening tap is over – a Back before it
// would leave the page).
async function openInfo(page) {
  await page.locator("header .info-pill").click();
  const sheet = page.locator("dialog.sheet-info");
  await expect(sheet).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  return sheet;
}

// The show sheet (S8): a tap on a row opens it. `which` is the row's index in the list or a show id;
// resolves with the sheet once it is open and its Back entry is written.
const showSheet = (page) => page.locator("dialog.sheet-show");
async function openShow(page, which = 0) {
  const row =
    typeof which === "number"
      ? page.locator("#list .show").nth(which)
      : page.locator(`#list .show[data-id="${which}"]`);
  await row.locator("button.row").click();
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  // Where it rests: the slide-up is over (a measurement mid-way reads a box still moving).
  await sheet.evaluate((d) =>
    Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))),
  );
  return sheet;
}
// Mein Plan in storage before the page loads: { showId: value } (the old stars wrote "interested" / "going").
async function seedPlan(page, marks, missing) {
  await page.addInitScript(
    ([m, x]) => {
      try {
        localStorage.setItem("jahgenda.marks", JSON.stringify(m));
        if (x) localStorage.setItem("jahgenda.marks.missing", JSON.stringify(x));
      } catch {
        /* private mode */
      }
    },
    [marks, missing || null],
  );
}

// The keyboard's Tab. WebKit (Safari) moves only between text fields on Tab and reaches links and buttons
// with Option-Tab; the iPhone WebKit projects press that.
async function pressTab(page, { shift = false } = {}) {
  const webkit = page.context().browser()?.browserType().name() === "webkit";
  await page.keyboard.press(`${shift ? "Shift+" : ""}${webkit ? "Alt+" : ""}Tab`);
}

// To the very end of the page. The months off screen are laid out only on the way (content-visibility), so
// the page grows while it scrolls: again until the bottom stays the bottom.
async function scrollToEnd(page) {
  let last = -1;
  await expect
    .poll(async () => {
      const { height, atEnd } = await page.evaluate(async () => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const height = document.documentElement.scrollHeight;
        return { height, atEnd: Math.ceil(window.scrollY + window.innerHeight) >= height - 1 };
      });
      const settled = atEnd && height === last; // twice the same end: the rows scrolled past are laid out
      last = height;
      return settled;
    })
    .toBe(true);
}

// Elements whose box reaches past the right edge of the viewport. body has overflow-x: clip (a safety
// net), so documentElement.scrollWidth never grows: a scrollWidth check passes while content is cut off.
// Hidden elements (no box) and content inside a container that scrolls sideways on purpose are skipped,
// and so is the inside of the map (Leaflet): its tiles and pins lie on a plane larger than the screen by
// design – while the map loads, tiles reach 1600 px – and the map's own box (overflow: hidden) clips them;
// that box is still measured. Not every overflow: hidden container is skipped – a box that clips a row at
// the screen's edge cuts the row off just the same.
function clippedAtRight(page) {
  return page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const scrolls = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll") return true;
      }
      return false;
    };
    const inMap = (el) => Boolean(el.parentElement && el.parentElement.closest(".leaflet-container"));
    return [...document.querySelectorAll("body *")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => r.width && r.height && r.right > cw + 1 && !scrolls(el) && !inMap(el))
      .sort((a, b) => b.r.right - a.r.right)
      .slice(0, 3)
      .map(
        ({ el, r }) =>
          `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${String(el.className).split(" ")[0]} right=${Math.round(r.right)}`,
      );
  });
}

// The installed app (home-screen icon): navigator.standalone (iOS) and display-mode: standalone as the
// page's own code asks for it (matchMedia), before the page loads.
async function asInstalledApp(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { get: () => true, configurable: true });
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) =>
      /display-mode:\s*standalone/.test(q)
        ? {
            matches: true,
            media: q,
            onchange: null,
            addEventListener() {},
            removeEventListener() {},
            addListener() {},
            removeListener() {},
            dispatchEvent: () => false,
          }
        : mm(q);
  });
}

// axe on the current state. The entry animations fade rows in; mid-fade, axe measures half-transparent
// text and reports contrast that a visitor never sees – so animations are off (the callers emulate
// reduced motion) and the page gets a beat. WCAG 2.0, 2.1 and 2.2, levels A and AA (S11 added 2.2 AA:
// target sizes of 24 px and more).
async function axe(page, what) {
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude(".leaflet-container") // third-party map widget (tiles, attribution from OSM)
    .analyze();
  const report = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
  expect(report, `axe on ${what}`).toEqual([]);
}

module.exports = {
  test,
  expect,
  textAt100,
  TODAY,
  NOW,
  iso,
  plusDays,
  FIXTURE,
  useClock,
  useFixture,
  openList,
  DEFAULT_ART,
  DEFAULT_HASH,
  inArt,
  ALL_TYPES,
  rememberFilters,
  remembered,
  watchErrors,
  results,
  resultLine,
  openFilter,
  filterClosed,
  pickWann,
  pickWo,
  pickWas,
  search,
  tab,
  openInfo,
  showSheet,
  openShow,
  seedPlan,
  pressTab,
  scrollToEnd,
  clippedAtRight,
  asInstalledApp,
  axe,
  show,
  fixtureShows,
  noShowThisMonth,
  oneOfEachType,
  PAST_PLANNED,
  monthKey,
  nextMonth,
};
