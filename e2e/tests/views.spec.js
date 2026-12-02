// The tab bar (PLAN S7: Liste · Karte · Kalender · Mein Plan, fixed at the bottom), Kalender as a date
// picker and Karte as the full-height map with its venue sheet (PLAN §5.5, story S10).
const {
  test,
  expect,
  TODAY,
  iso,
  useFixture,
  openList,
  tab,
  showSheet,
  openShow,
  show,
  fixtureShows,
  seedPlan,
  scrollToEnd,
  noShowThisMonth,
  openFilter,
  FIXTURE,
  inArt,
  DEFAULT_HASH,
} = require("./helpers");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await openList(page);
});

// --- Kalender: the date picker (S10) -------------------------------------------------------------------

const de = (o, d) => new Intl.DateTimeFormat("de-CH", o).format(d);
const monthOf = (step) => new Date(TODAY.getFullYear(), TODAY.getMonth() + step, 1);
// The calendar's title for the month `step` months from today, as the page writes it («Oktober 2026»).
const monthTitle = (step) => de({ month: "long", year: "numeric" }, monthOf(step));
// «Mi 14. Okt.»: a day in the scope line.
const weekdayDate = (d) =>
  `${de({ weekday: "short" }, d).replace(".", "")} ${de({ day: "numeric", month: "short" }, d)}`;
const nShows = (n) => `${n} Show${n === 1 ? "" : "s"}`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The fixture's upcoming shows in the month `step` months from today (none of them runs over days), under
// an Art: Kalender follows the filters, so by default the first visit's Konzert + Festival; [] every type,
// as a link without art= has it.
const upcomingIn = (step, art) => {
  const m = monthOf(step);
  return fixtureShows().filter((s) => {
    const d = new Date(`${s.date}T12:00`);
    return (
      s.date >= iso(TODAY) &&
      d.getFullYear() === m.getFullYear() &&
      d.getMonth() === m.getMonth() &&
      inArt(art)(s)
    );
  });
};
// The address of a tab at the defaults: «#art=concert,festival&view=calendar».
const viewHash = (view) => new RegExp(`${DEFAULT_HASH}&view=${view}$`);
const cal = (page) => page.locator("#calendar");
const onMonth = (page) => page.locator("#calendar .cal-month:not([inert])");
// A real load with this hash (a fresh start, not a hash change on the page that is open).
async function load(page, hash) {
  await page.goto(`/${hash}`);
  await page.reload();
}

test("Kalender: a Mo–So grid of the month of the next show, with that month's rows", async ({ page }) => {
  await tab(page, "calendar").click();
  await expect(cal(page)).toBeVisible();
  await expect(page.locator("#list")).toBeHidden();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(0)); // today has a show
  await expect(cal(page).locator(".cal-dow")).toHaveText(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
  const month = onMonth(page);
  // Today: a ring, and the date screen readers call current.
  await expect(month.locator(".cal-cell.today")).toHaveCount(1);
  await expect(month.locator(".cal-cell.today")).toHaveAttribute("aria-current", "date");
  await expect(month.locator(".cal-cell.today")).toHaveAttribute("data-day", iso(TODAY));
  // One gold dot on each day with a show, from today on.
  const days = [...new Set(upcomingIn(0).map((s) => s.date))];
  await expect(month.locator(".cal-cell.has")).toHaveCount(days.length);
  for (const d of days) await expect(month.locator(`[data-day="${d}"] .cal-dot`)).toHaveCount(1);
  // Past days are muted text, not buttons; the buttons in red are the month's coming Saturdays and Sundays
  // (on its last weekdays none is left: the heads Sa / So are red all the same).
  await expect(month.locator(".cal-cell.past")).toHaveCount(TODAY.getDate() - 1);
  await expect(month.locator("button.cal-cell.past, button.cal-cell.other")).toHaveCount(0);
  await expect(cal(page).locator(".cal-dow.we")).toHaveText(["Sa", "So"]);
  const weekend = [];
  for (let d = new Date(TODAY); d.getMonth() === TODAY.getMonth(); d.setDate(d.getDate() + 1))
    if (d.getDay() === 0 || d.getDay() === 6) weekend.push(iso(d));
  const red = await month
    .locator("button.cal-cell.weekend")
    .evaluateAll((els) => els.map((e) => e.dataset.day));
  expect(red).toEqual(weekend);
  // No day picked: the rows of the month on screen.
  const n = upcomingIn(0).length;
  await expect(cal(page).locator(".cal-scope")).toHaveText(`${de({ month: "long" }, TODAY)} · ${nShows(n)}`);
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(n);

  await tab(page, "list").click();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // one is past, one no Art of it
  await expect(cal(page)).toBeHidden();
});

test("Kalender: a tapped day filters the rows; «✕ Ganzer Monat» brings the month back", async ({ page }) => {
  // The rows come up at once: a click while they are still sliding up lands on a moving page, where
  // Playwright's scroll-into-view retries swipe the month track along (a finger cannot).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tab(page, "calendar").click();
  const month = onMonth(page);
  const today = month.locator(`[data-day="${iso(TODAY)}"]`);
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await expect(month.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(1);
  await expect(cal(page).locator(".cal-day .show .row")).toContainText("Roots Night");
  await expect(cal(page).locator(".cal-scope")).toHaveText(
    new RegExp(`^${esc(weekdayDate(TODAY))} · 1 Show\\s*·\\s*✕\\s*Ganzer Monat$`),
  );
  // A day without a show can be picked too: it says so. (On a month's last day there is none left.)
  const free = month.locator("button.cal-cell:not(.has)");
  if (await free.count()) {
    const day = free.first();
    const key = await day.getAttribute("data-day");
    await day.click();
    await expect(cal(page).locator(".cal-scope")).toContainText(
      `${weekdayDate(new Date(`${key}T12:00`))} · 0 Shows`,
    );
    await expect(cal(page).locator(".cal-day .show")).toHaveCount(0);
  }
  // A second tap on the picked day, or «✕ Ganzer Monat»: the whole month again.
  if ((await today.getAttribute("aria-pressed")) !== "true") await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "false");
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(0).length);
  await today.click();
  await cal(page).locator(".cal-whole").click();
  await expect(month.locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(today).toBeFocused(); // the button went with the picked day: the focus is back on that day
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(0).length);
  // The picked day is the calendar's own: Liste is untouched.
  await today.click();
  await tab(page, "list").click();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault);
});

test("Kalender: ‹ ›, the ←/→ keys and a swipe (scrollLeft) change the month", async ({ page }) => {
  await tab(page, "calendar").click();
  const title = cal(page).locator(".cal-title");
  const prev = cal(page).locator('[data-cal="-1"]');
  const next = cal(page).locator('[data-cal="1"]');
  const track = cal(page).locator(".cal-track");
  const settled = (step) =>
    expect
      .poll(() => track.evaluate((t, s) => Math.abs(t.scrollLeft - s * t.clientWidth), step))
      .toBeLessThan(2);
  // The title is a polite live region: a screen reader hears the new month, however it changed.
  await expect(title).toHaveAttribute("aria-live", "polite");
  // The months run from this one to the last one with a show (the fixture's: next month).
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(title).toHaveText(monthTitle(1));
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(1).length);
  await expect(next).toBeDisabled();
  await settled(1);
  await prev.click();
  await expect(title).toHaveText(monthTitle(0));
  await settled(0);
  // Only the month on screen can be reached: the others are inert.
  await expect(cal(page).locator(".cal-month:not([inert])")).toHaveCount(1);
  await expect(cal(page).locator(".cal-month:not([inert])")).toHaveAttribute(
    "data-month",
    iso(monthOf(0)).slice(0, 7),
  );

  // The swipe is the browser's own scroll-snap: the month follows the track.
  await track.evaluate((t) => t.scrollTo({ left: t.clientWidth, behavior: "instant" }));
  await expect(title).toHaveText(monthTitle(1));
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(1).length);
  await track.evaluate((t) => t.scrollTo({ left: 0, behavior: "instant" }));
  await expect(title).toHaveText(monthTitle(0));

  // The keys, with the focus in the calendar: → next month, ← back; the focus stays in the grid.
  await onMonth(page).locator("button.cal-cell").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(title).toHaveText(monthTitle(1));
  await expect(onMonth(page).locator("button.cal-cell").first()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(title).toHaveText(monthTitle(0));
  await expect(onMonth(page).locator("button.cal-cell").first()).toBeFocused();
});

test("Kalender opens on the month of the next show it lists, never on an empty one", async ({ page }) => {
  // A search that leaves only next month's shows (Search, Wo and Was apply on Kalender).
  await load(page, "#q=Next%20Month&view=calendar");
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(1));
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(2);
  await expect(onMonth(page).locator(".cal-cell.has")).toHaveCount(2);
  // This month stays reachable, and says it has none.
  await cal(page).locator('[data-cal="-1"]').click();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(0));
  await expect(onMonth(page).locator(".cal-cell.has")).toHaveCount(0);
  await expect(cal(page).locator(".cal-scope")).toContainText(
    `Keine Shows im ${de({ month: "long" }, TODAY)}`,
  );
});

// No show at all this month (helpers.js noShowThisMonth, S11): the list starts with next month, Wann's
// «Heute» is dimmed, Kalender opens on next month – and this month is one ‹ away, saying it has none.
test("with no show this month the list and Kalender start with next month", async ({ page }) => {
  await useFixture(page, { shows: noShowThisMonth() });
  await page.reload();
  await expect(page.locator("#list .show")).toHaveCount(2);
  await expect(page.locator("#list h2.month").first()).toHaveAccessibleName(monthTitle(1));
  const when = await openFilter(page, "when");
  await expect(when.locator('[data-wann="today"]')).toHaveClass(/\bnone\b/);
  await page.keyboard.press("Escape");
  await expect(when).toBeHidden();
  await tab(page, "calendar").click();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(1));
  await expect(onMonth(page).locator(".cal-cell.has")).toHaveCount(2);
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(2);
  await cal(page).locator('[data-cal="-1"]').click();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(0));
  await expect(onMonth(page).locator(".cal-cell.has")).toHaveCount(0);
  await expect(cal(page).locator(".cal-scope")).toContainText(
    `Keine Shows im ${de({ month: "long" }, TODAY)}`,
  );
});

test("Kalender: an empty month says so and offers the next show", async ({ page }) => {
  // A show three months ahead: the month before it has none.
  const later = new Date(TODAY.getFullYear(), TODAY.getMonth() + 3, 5);
  await useFixture(page, { extra: [show(later, "Spring Skank", "Dachstock", ["ska"])] });
  await page.reload();
  await tab(page, "calendar").click();
  const next = cal(page).locator('[data-cal="1"]');
  await next.click();
  await next.click();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(2));
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(0);
  await expect(cal(page).locator(".cal-scope")).toHaveText(
    new RegExp(
      `^Keine Shows im ${de({ month: "long" }, monthOf(2))}\\s+–\\s+nächste: ${esc(weekdayDate(later))}\\s*›$`,
    ),
  );
  await cal(page).locator(".cal-next-show").click();
  await expect(cal(page).locator(".cal-title")).toHaveText(monthTitle(3));
  await expect(onMonth(page).locator(`[data-day="${iso(later)}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(1);
  await expect(cal(page).locator(".cal-day .show .row")).toContainText("Spring Skank");
});

// A link without art= is every type: Kalender counts all of them.
test("Kalender ignores a Wann set on Liste; back on Liste it is still set", async ({ page }) => {
  await load(page, "#wann=today");
  await expect(page.locator("#list .show")).toHaveCount(1);
  await tab(page, "calendar").click();
  // No Wann here: the grid is the «when».
  await expect(page.locator("#toggle-when")).toBeHidden();
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(0, []).length);
  await cal(page).locator('[data-cal="1"]').click();
  await expect(cal(page).locator(".cal-day .show")).toHaveCount(upcomingIn(1, []).length);
  await expect(page).toHaveURL(/wann=today/);
  await tab(page, "list").click();
  await expect(page.locator("#toggle-when")).toBeVisible();
  await expect(page.locator("#list .show")).toHaveCount(1);
  await expect(page).toHaveURL(/wann=today/);
});

// The result line and the hidden status follow: on Kalender they count its shows and leave the Wann out.
test("on Kalender the result line counts Kalender's shows, without the Liste Wann", async ({ page }) => {
  await load(page, "#wann=today&q=Rote");
  await expect(page.locator("#status")).toContainText("Nichts gefunden für «Rote» · Heute");
  await tab(page, "calendar").click();
  await expect(page.locator("#results")).toHaveText("2 Shows · «Rote» · Zurücksetzen");
  await expect(page.locator("#results-live")).toHaveText("2 Shows · «Rote»");
  // «Zurücksetzen» here goes back to the defaults (the Liste Wann cleared too); the focus goes to «Wo», «Wann»
  // is hidden.
  await page.locator("#results [data-reset]").click();
  await expect(page.locator("#toggle-where")).toBeFocused();
  await expect(page).toHaveURL(viewHash("calendar"));
  await expect(page.locator("#results-live")).toHaveText(`${FIXTURE.byDefault} Shows, Filter zurückgesetzt`);
});

test("offline or stale, the line above the Kalender rows says so (A15)", async ({ page, context }) => {
  await tab(page, "calendar").click();
  await expect(cal(page).locator(".stamp-note")).toHaveCount(0); // fresh data, online: no line
  await context.setOffline(true);
  const note = cal(page).locator(".stamp-note");
  await expect(note).toHaveText(/^Offline – Stand vom \S+ \d{1,2}\. \S+$/);
  await expect(cal(page).locator(".cal-day .show").first()).toBeVisible();
  const line = await note.boundingBox();
  const scope = await cal(page).locator(".cal-scope").boundingBox();
  const row = await cal(page).locator(".cal-day .show").first().boundingBox();
  const grid = await cal(page).locator(".cal-track").boundingBox();
  expect(line.y).toBeGreaterThanOrEqual(grid.y + grid.height); // under the grid …
  expect(line.y + line.height).toBeLessThanOrEqual(scope.y); // … above the rows
  expect(scope.y + scope.height).toBeLessThanOrEqual(row.y);
  await context.setOffline(false);
  await expect(note).toHaveCount(0);
  // Data older than three days: «Zuletzt aktualisiert am …» in the same place.
  await useFixture(page, { updated: new Date(TODAY.getTime() - 4 * 864e5) });
  await page.reload();
  await expect(note).toHaveText(/^Zuletzt aktualisiert am /);
});

// --- Karte: the map between the bars (S10) -------------------------------------------------------------

const map = (page) => page.locator("#map");
const leaflet = (page) => expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 20_000 });
// The zoom the map shows, read off its tiles' addresses (…/12/2137/1446.png).
const tileZoom = (page) =>
  page
    .locator("#map img.leaflet-tile")
    .first()
    .getAttribute("src")
    .then((src) => Number((src || "").split("/").at(-3)));

test("Karte fills the room between the filter line and the tab bar; the page never scrolls", async ({
  page,
  isMobile,
}) => {
  for (const [width, height] of isMobile
    ? [
        [390, 664],
        [360, 780],
      ]
    : [[1280, 800]]) {
    await page.setViewportSize({ width, height });
    await tab(page, "map").click();
    await expect(page.locator("#map-view")).toBeVisible();
    // No header and no list end on this tab: nothing to scroll past.
    await expect(page.locator("header.head")).toBeHidden();
    await expect(page.locator("#foot")).toBeHidden();
    expect(await barOnScreen(page), `the tab bar at ${width}`).toBe(true);
    const m = await page.evaluate(() => {
      window.scrollTo(0, 500);
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollHeight - innerHeight,
        y: window.scrollY,
        map: box("map").toJSON(),
        line: box("filters").bottom,
        bar: box("tabbar").top,
      };
    });
    expect(m.overflow, `the page scrolls at ${width}`).toBeLessThanOrEqual(0);
    expect(m.y).toBe(0);
    expect(m.map.top).toBeGreaterThanOrEqual(m.line - 0.5);
    expect(m.map.bottom).toBeLessThanOrEqual(m.bar + 0.5);
    expect(m.map.height).toBeGreaterThan(240);
    // Back on Liste the header and the list end are there again.
    await tab(page, "list").click();
    await expect(page.locator("header.head")).toBeVisible();
    await expect(page.locator("#foot")).toBeAttached();
  }
});

test("the map loads Leaflet, fits the filtered pins and folds close ones into clusters", async ({ page }) => {
  await tab(page, "map").click();
  await expect(page.locator("#list")).toBeHidden();
  // Leaflet (unpkg) and tiles (OSM) come from the net; give the first load some room.
  await leaflet(page);
  const pins = map(page).locator(".pin-icon");
  const clusters = map(page).locator(".cluster-icon");
  await expect.poll(async () => (await pins.count()) + (await clusters.count())).toBeGreaterThan(0);
  // No legend, no «Ohne Standort» list, no «you are here».
  await expect(page.locator("#map-rest, .map-legend")).toHaveCount(0);

  // Pins that would sit on top of each other at this zoom are one cluster badge: named, and a tap
  // zooms into that group until the pins come apart (every pin is reachable with a thumb).
  for (let i = 0; i < 6 && (await clusters.count()); i++) {
    await expect(clusters.first()).toHaveAttribute("aria-label", /^\d+ Clubs mit \d+ Shows: hineinzoomen$/);
    // The badge counts shows, as the pins' badges do (not the clubs).
    const shows = (await clusters.first().getAttribute("aria-label")).match(/mit (\d+) Shows/)[1];
    await expect(clusters.first()).toHaveText(shows);
    const before = (await pins.count()) + (await clusters.count());
    await clusters.first().click();
    await expect.poll(async () => (await pins.count()) + (await clusters.count())).toBeGreaterThan(before);
  }
  expect(await pins.count()).toBeGreaterThan(0);
  // Nothing covers a pin's head or a badge inside the frame: every one of them is hit at its centre.
  expect(
    await page.evaluate(() => {
      const frame = document.getElementById("map").getBoundingClientRect();
      return [...document.querySelectorAll("#map .pin-icon, #map .cluster-icon")]
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return (
            b.top >= frame.top && b.bottom <= frame.bottom && b.left >= frame.left && b.right <= frame.right
          );
        })
        .map((e) => {
          const b = e.getBoundingClientRect();
          const t = document.elementFromPoint(
            b.left + b.width / 2,
            b.top + (e.classList.contains("pin-icon") ? 12 : 20),
          );
          return t === e || e.contains(t);
        })
        .every(Boolean);
    }),
  ).toBe(true);
  // Every pin is a button named after its venue (not after the count badge Leaflet would read out).
  await expect(pins.first()).toHaveAttribute("aria-label", /^[^,]+, [^:]+: \d Shows? anzeigen$/);
  await expect(pins.first()).toHaveAttribute("role", "button");
  await expect(map(page)).toHaveAttribute("role", "region");
  await expect(map(page).locator(".leaflet-control-attribution a").first()).toHaveAttribute(
    "title",
    "Leaflet-Website öffnen",
  );

  // Fitted to the filtered pins, never closer than zoom 12: one venue left, zoom 12 on it.
  await load(page, "#q=Dachstock&view=map");
  await leaflet(page);
  await expect(pins).toHaveCount(1);
  await expect.poll(() => tileZoom(page)).toBe(12);
});

test("a pin opens the venue sheet with its rows, a row the show sheet on top; Back and ✕ lead back to the pin", async ({
  page,
}) => {
  await load(page, "#q=Dachstock&view=map");
  await leaflet(page);
  const pin = map(page).locator(".pin-icon");
  await expect(pin).toHaveAttribute("aria-label", "Dachstock, Bern: 2 Shows anzeigen");
  await expect(pin).toHaveAttribute("aria-haspopup", "dialog");
  // One step closer than the fit: a plan made below must not undo it.
  await expect.poll(() => tileZoom(page)).toBe(12);
  await map(page).locator(".leaflet-control-zoom-in").click();
  await expect.poll(() => tileZoom(page)).toBe(13);
  await pin.click();
  const venue = page.locator("dialog.sheet-venue");
  await expect(venue).toBeVisible();
  await expect(venue).toHaveAccessibleName("Dachstock");
  await expect(venue.locator(".venue-where")).toHaveText(/^\s*Bern\s*·\s*2 Shows\s*$/);
  const rows = venue.locator(".show");
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator(".row")).toContainText("Roots Night");
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  const under = await page.evaluate(() => history.state.overlay);

  // A row: the show sheet on top of the venue sheet – without «Auf der Karte zeigen», the venue is on the map.
  await rows.first().locator(".row").click();
  await expect(showSheet(page)).toBeVisible();
  await expect(showSheet(page)).toHaveAccessibleName("Roots Night");
  await expect(showSheet(page).locator('[data-act="map"]')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate((u) => (history.state && history.state.overlay) || u, under))
    .not.toBe(under);
  // Back closes only the show sheet: the venue sheet is still there, with the focus on the row.
  await page.goBack();
  await expect(showSheet(page)).toBeHidden();
  await expect(venue).toBeVisible();
  await expect(rows.first().locator(".row")).toBeFocused();
  // Plan the other show from there: the pin gets its star, the map keeps the zoom the visitor chose.
  await rows.nth(1).locator(".row").click();
  await showSheet(page).locator('[data-act="plan"]').click();
  await page.keyboard.press("Escape");
  await expect(showSheet(page)).toBeHidden();
  // ✕ closes the venue sheet; the focus is back on the pin – the one drawn after the plan.
  await venue.locator(".sheet-close").click();
  await expect(venue).toBeHidden();
  await expect(map(page).locator(".pin-icon.going")).toHaveCount(1);
  await expect(map(page).locator(".pin-icon")).toBeFocused();
  await expect.poll(() => tileZoom(page)).toBe(13);
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
});

test("«Auf der Karte zeigen» in a show sheet opens Karte on that venue", async ({ page }) => {
  const sheet = await openShow(page, 0); // Roots Night, Dachstock in Bern
  const go = sheet.locator('[data-act="map"]');
  await expect(go).toHaveText("Auf der Karte zeigen›");
  await go.click();
  await expect(sheet).toBeHidden();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(viewHash("map"));
  await leaflet(page);
  // Centred on the venue, close enough for its pin to stand alone (the pin's tip is the spot).
  const pin = map(page).locator('.pin-icon[aria-label^="Dachstock"]');
  await expect(pin).toBeVisible();
  await expect.poll(() => tileZoom(page)).toBe(15);
  const frame = await map(page).boundingBox();
  const box = await pin.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(20);
  expect(Math.abs(box.y + box.height - (frame.y + frame.height / 2))).toBeLessThan(20);
});

// Kalender ignores a Liste Wann and Mein Plan every filter: «Auf der Karte zeigen» from there still finds the
// venue's pin on the map (drawn for the show asked for, as long as Karte is on screen).
test("«Auf der Karte zeigen» shows the venue's pin also when the filters leave the show out", async ({
  page,
}) => {
  const frame = async () => {
    await leaflet(page);
    const pin = map(page).locator('.pin-icon[aria-label^="Rote Fabrik"]');
    await expect(pin).toBeVisible();
    await expect.poll(() => tileZoom(page)).toBe(15);
    const f = await map(page).boundingBox();
    const b = await pin.boundingBox();
    expect(
      b.x >= f.x && b.x + b.width <= f.x + f.width && b.y >= f.y && b.y + b.height <= f.y + f.height,
    ).toBe(true);
  };
  // Wann «Heute» on Liste (Roots Night at the Dachstock), a Kalender row next month at the Rote Fabrik.
  await load(page, "#wann=today");
  await tab(page, "calendar").click();
  await cal(page).locator('[data-cal="1"]').click();
  await cal(page).locator(".cal-day .show .row", { hasText: "Next Month Ska" }).click();
  await showSheet(page).locator('[data-act="map"]').click();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await frame();
  await expect(map(page).locator(".pin-icon")).toHaveCount(2); // the Dachstock (Heute) and the Rote Fabrik
  // Another tab lets it go: back on Karte only the filtered pin is left.
  await tab(page, "list").click();
  await tab(page, "map").click();
  await expect(map(page).locator(".pin-icon")).toHaveCount(1);
  await expect(map(page).locator('.pin-icon[aria-label^="Dachstock"]')).toHaveCount(1);

  // Mein Plan under a search that finds nothing: the card's sheet leads to a map with its pin, not to
  // «Nichts gefunden».
  const ska = fixtureShows().find((s) => s.title === "Next Month Ska").id;
  await seedPlan(page, { [ska]: "going" });
  await load(page, "#q=zzzznotfound&view=plan");
  await page.locator(`.plan-card[data-id="${ska}"] .card-open`).click();
  await showSheet(page).locator('[data-act="map"]').click();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await frame();
  await expect(map(page).locator(".pin-icon")).toHaveCount(1);
  await expect(page.locator("#status")).toBeHidden();
});

test("offline the map says so and leads back to the list", async ({ page, context }) => {
  await context.setOffline(true);
  await tab(page, "map").click();
  const note = map(page).locator(".map-note.offline");
  await expect(note).toContainText("Die Karte braucht Internet. Die Liste geht auch offline.");
  await note.getByRole("button", { name: "Zur Liste" }).click();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await context.setOffline(false);
});

// The tab lives in the address only (#view=calendar, replaceState): a reload keeps it, a fresh start
// (the installed app's start_url, a plain link) opens on Liste – nothing remembers it in localStorage.
test("a reload keeps the tab; a fresh start opens on Liste", async ({ page }) => {
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(page).toHaveURL(viewHash("calendar"));
  await page.reload();
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await page.goto("/");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => localStorage.getItem("jahgenda.view"))).toBeNull();
});

// --- The app shell (PLAN S7) ---------------------------------------------------------------------------

// The bar's whole box inside the window, and nothing of the page on top of its middle.
async function barOnScreen(page) {
  return page.evaluate(() => {
    const bar = document.getElementById("tabbar");
    const b = bar.getBoundingClientRect();
    const ok = b.top >= 0 && b.bottom <= innerHeight + 0.5 && b.height > 0 && b.width > 0;
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return ok && bar.contains(hit);
  });
}

test("the tab bar: Liste · Karte · Kalender · Mein Plan, named, on screen on every tab", async ({
  page,
  isMobile,
}) => {
  const nav = page.getByRole("navigation", { name: "Ansichten" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("button")).toHaveText(["Liste", "Karte", "Kalender", "Mein Plan"]);
  // 360 px too on the phone project (the small Android phone; the bar's four columns stay put).
  for (const width of isMobile ? [390, 360] : [1280]) {
    if (isMobile) await page.setViewportSize({ width, height: 780 });
    for (const name of ["list", "map", "calendar", "plan", "list"]) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
      await expect(page.locator('#tabbar [aria-current="page"]')).toHaveCount(1);
      // Polled: a filter change runs in a view transition (filters.svelte.js applyFilter), and while its
      // cross-fade runs the old page's picture lies over everything, the bar too, so a hit test misses it.
      // The first load's own filter pass can still be fading when the tabs are tapped (CI, Desktop Chrome,
      // E2E_TODAY edge days, with the boot shell's early data fetch). A bar that is really covered never passes.
      await expect.poll(() => barOnScreen(page), { message: `${name} at ${width}` }).toBe(true);
      // Every tab is a full target: 44 px or more each way.
      const box = await tab(page, name).boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    // At the end of the list the bar still covers nothing: the page ends above it. Measured right after a
    // scroll to the very end, again until it holds: in WebKit a month section (content-visibility) can be
    // laid out some frames after the jump and push the end a few pixels down, out of the scrolled-to end
    // (CI, iPhone SE WebKit at 200 %, 2026-10-31: 5 px). A bar that really covers the end never passes.
    await scrollToEnd(page);
    await expect(page.locator("#foot .end-info")).toBeInViewport();
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            window.scrollTo(0, document.documentElement.scrollHeight);
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const end = document.getElementById("foot").getBoundingClientRect().bottom;
            return document.getElementById("tabbar").getBoundingClientRect().top - end;
          }),
        { message: `the page ends above the bar at ${width}` },
      )
      .toBeGreaterThanOrEqual(0);
  }
});

test("switching tabs adds no history entry; the tab is in the address", async ({ page }) => {
  const entries = await page.evaluate(() => history.length);
  for (const name of ["calendar", "map", "plan", "list", "calendar"]) await tab(page, name).click();
  await expect(page).toHaveURL(viewHash("calendar"));
  expect(await page.evaluate(() => history.length)).toBe(entries);
  await tab(page, "list").click();
  await expect(page).not.toHaveURL(/view=/);
  expect(await page.evaluate(() => history.length)).toBe(entries);
});

test("tapping the active tab scrolls back to the top", async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await tab(page, "list").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
});

test("#view=calendar and #view=map land on their tab", async ({ page }) => {
  await page.goto("/#view=calendar");
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await page.goto("/#view=map");
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#list")).toBeHidden();
});

// On a touch screen the keyboard is up while the search field has the focus: the bar steps aside so
// it does not ride on top of the keyboard. With a mouse it stays.
test("the tab bar steps aside while the search field has the focus on a touch screen", async ({
  page,
  hasTouch,
}) => {
  await page.locator("#search-open").click(); // «Suche»: the field opens with the focus in it
  await expect(page.locator("#q")).toBeFocused();
  if (hasTouch) await expect(page.locator("#tabbar")).toBeHidden();
  else await expect(page.locator("#tabbar")).toBeVisible();
  await page.keyboard.press("Enter"); // Enter closes the keyboard
  await expect(page.locator("#q")).toBeHidden();
  await expect(page.locator("#tabbar")).toBeVisible();
});

// A desktop shows the phone app's column: centred, 600 px, the tab bar its foot.
test("a desktop shows the centred 600 px column", async ({ page, isMobile }) => {
  test.skip(isMobile, "the desktop layout");
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const head = await page.locator("header.head").boundingBox();
  expect(head.width).toBeLessThanOrEqual(600);
  expect(Math.abs(head.x - (vw - head.x - head.width))).toBeLessThanOrEqual(1);
  const bar = await page.locator("#tabbar").boundingBox();
  expect(Math.round(bar.width)).toBe(600);
  expect(Math.abs(bar.x - (vw - bar.x - bar.width))).toBeLessThanOrEqual(1);
});
