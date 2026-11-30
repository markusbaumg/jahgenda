// Shared helpers: a deterministic show fixture (served instead of data/shows.json, so no test depends on
// what the scraper found; dates relative to a fixed «today»), the page's clock set to that day, a
// console-error collector and the axe-core check.
const { expect } = require("@playwright/test");
const { default: AxeBuilder } = require("@axe-core/playwright");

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
// A day in next month, so the histogram always has a second month with a bar.
const nextMonth = (day) => new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, day);
// The month key the page uses for its histogram bars ("YYYY-M", no padding).
const monthKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}`;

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
  perCanton: { ZH: 3, BE: 2, LU: 1 },
  ska: 2,
  nextMonthKey: monthKey(nextMonth(9)),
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
// `updated` stamps the data (default: NOW, the page's clock); `extra` adds shows to the fixture for one test.
async function useFixture(page, { install = false, updated = NOW, extra = [] } = {}) {
  await useClock(page);
  await page.route("**/data/shows.json", (route) =>
    route.fulfill({
      json: { updated: updated.toISOString(), source: "scraper", shows: [...fixtureShows(), ...extra] },
    }),
  );
  await page.route("**/ics/*.ics", (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop().slice(0, -4));
    if (![...fixtureShows(), ...extra].some((s) => s.id === id))
      return route.fulfill({ status: 404, body: "Not Found" });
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

// The results line («6 Shows · …», «2 Shows für diese Auswahl …»): the live region screen readers hear
// after every filter change (the footer's copy of it went in plan S2).
const results = (page) => page.locator("#results-live");

// The count on a chip («Ska 2») carries its unit as screen-reader text (", 2 Shows"), so the
// accessible name still contains the visible words. Matches the whole <small>.
const chipCount = (n) => new RegExp(`^, ${n} Show${n === 1 ? "" : "s"}$`);
// The active-filter pill of one dimension (q, genre, format, canton, month, range) on the results row.
const pill = (page, kind, value) =>
  page.locator(`#results .fpill[data-remove="${kind}"]${value ? `[data-value="${value}"]` : ""}`);

// A chip in the genre row. The row scrolls sideways with scroll-behavior: smooth and scroll-snap, and
// Playwright's own scroll-into-view races that animation: on CI's wider fonts the click landed between
// two chips while the row was still moving (a11y.spec, 2026-10-13). A chip left half-visible at the
// row's edge fails too: mousedown focuses it, the focus scroll moves the row, mouseup lands elsewhere
// and no click fires – the chip ends up focused but not pressed (CI, iPhone 13). So: scroll the chip to
// the centre instantly, let the snap settle for two frames, then click like a user.
async function clickChip(page, selector) {
  const chip = page.locator(selector);
  await chip.evaluate((el) => el.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await chip.click();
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

// axe on the current state. The entry animations fade rows in; mid-fade, axe measures half-transparent
// text and reports contrast that a visitor never sees – so animations are off (the callers emulate
// reduced motion) and the page gets a beat.
async function axe(page, what) {
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude(".leaflet-container") // third-party map widget (tiles, attribution from OSM)
    .analyze();
  const report = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
  expect(report, `axe on ${what}`).toEqual([]);
}

module.exports = {
  TODAY,
  NOW,
  iso,
  plusDays,
  FIXTURE,
  useClock,
  useFixture,
  openList,
  watchErrors,
  results,
  chipCount,
  pill,
  clickChip,
  tab,
  openInfo,
  showSheet,
  openShow,
  seedPlan,
  axe,
  show,
  fixtureShows,
};
