// The tab bar (PLAN S7: Liste · Karte · Kalender · Mein Plan, fixed at the bottom), the calendar grid and the
// Leaflet map with pins.
const { test, expect } = require("@playwright/test");
const { FIXTURE, TODAY, useFixture, openList, tab } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await openList(page);
});

// The calendar's title for the month `step` months from today, as the page writes it («Oktober 2026»).
const monthTitle = (step) =>
  new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric" }).format(
    new Date(TODAY.getFullYear(), TODAY.getMonth() + step, 1),
  );

test("switches to the calendar and back", async ({ page }) => {
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await tab(page, "calendar").click();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "list")).not.toHaveAttribute("aria-current");
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(page.locator("#list")).toBeHidden();
  await expect(page.locator("#calendar .cal-title")).toHaveText(monthTitle(0));
  await expect(page.locator("#calendar .cal-dow")).toHaveCount(7);
  await expect(page.locator("#calendar .cal-cell.today")).toHaveCount(1);
  // The show of today sits in the grid (pill on desktop, dot on the phone) and in the day list below.
  await expect(page.locator("#calendar .cal-cell.today .pill")).toHaveCount(1);
  await expect(page.locator("#calendar .cal-day .show")).toHaveCount(1);

  // Next month: none of its own days is today. (In a month's last week today can still show up among the
  // leading days of the grid, greyed as another month's day – a day of this month, not of the next.)
  await page.locator('#calendar [data-cal="1"]').click(); // next month
  await expect(page.locator("#calendar .cal-title")).toHaveText(monthTitle(1));
  await expect(page.locator("#calendar .cal-cell.today:not(.other)")).toHaveCount(0);
  await page.locator('#calendar [data-cal="0"]').click(); // Heute
  await expect(page.locator("#calendar .cal-title")).toHaveText(monthTitle(0));
  await expect(page.locator("#calendar .cal-cell.today")).toHaveCount(1);

  await tab(page, "list").click();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.upcoming);
  await expect(page.locator("#calendar")).toBeHidden();
});

test("the map loads Leaflet and places pins", async ({ page }) => {
  await tab(page, "map").click();
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(page.locator("#list")).toBeHidden();
  // Leaflet (unpkg) and tiles (OSM) come from the net; give the first load some room.
  await expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 20_000 });
  const pins = page.locator("#map .pin-icon");
  const clusters = page.locator("#map .cluster-icon");
  expect((await pins.count()) + (await clusters.count())).toBeGreaterThan(0);
  await expect(page.locator("#map-rest .map-legend")).toBeVisible();

  // Pins that would sit on top of each other at this zoom are one cluster badge: named, and a tap
  // zooms into that group until the pins come apart (every pin is reachable with a thumb).
  for (let i = 0; i < 6 && (await clusters.count()); i++) {
    await expect(clusters.first()).toHaveAttribute("aria-label", /^\d+ Clubs mit \d+ Shows: hineinzoomen$/);
    // The badge counts shows, as the pins' badges and the legend do (not the clubs).
    const shows = (await clusters.first().getAttribute("aria-label")).match(/mit (\d+) Shows/)[1];
    await expect(clusters.first()).toHaveText(shows);
    const before = (await pins.count()) + (await clusters.count());
    await clusters.first().click();
    await expect.poll(async () => (await pins.count()) + (await clusters.count())).toBeGreaterThan(before);
  }
  expect(await pins.count()).toBeGreaterThan(0);
  // Nothing covers a pin's head or a badge: every one of them is hit at its centre. (Those under the tab
  // bar are below the fold, as those under the window's edge are: a scroll brings them up.)
  expect(
    await page.evaluate(() => {
      const map = document.getElementById("map").getBoundingClientRect();
      return [...document.querySelectorAll("#map .pin-icon, #map .cluster-icon")]
        .filter((e) => {
          const b = e.getBoundingClientRect();
          const fold = document.getElementById("tabbar").getBoundingClientRect().top;
          return b.top >= map.top && b.bottom <= map.bottom && b.top >= 0 && b.bottom <= fold;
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

  // Every pin is named after its venue (not after the count badge Leaflet would read out).
  await expect(pins.first()).toHaveAttribute("aria-label", /^[^,]+, [^:]+: \d Shows? anzeigen$/);
  await expect(page.locator("#map")).toHaveAttribute("role", "region");

  // A pin opens a popup listing the venue's shows; from the keyboard the focus lands in the popup,
  // Escape closes it and the pin has the focus again. (A pin inside the frame: the zoom into a cluster
  // above may have left others outside it.)
  const pin = pins.nth(
    await page.evaluate(() => {
      const m = document.getElementById("map").getBoundingClientRect();
      return [...document.querySelectorAll("#map .pin-icon")].findIndex((e) => {
        const b = e.getBoundingClientRect();
        return b.top >= m.top && b.bottom <= m.bottom && b.left >= m.left && b.right <= m.right;
      });
    }),
  );
  await pin.click();
  await expect(page.locator("#map .leaflet-popup .popup-shows li").first()).toBeVisible();
  await expect(page.locator("#map .leaflet-popup-close-button")).toHaveAttribute("aria-label", "Schliessen");
  // The popup fits the frame, × and all (it was clipped at the frame's right edge on narrow phones).
  const frame = await page.locator("#map").boundingBox();
  const wrap = await page.locator("#map .leaflet-popup-content-wrapper").boundingBox();
  const close = await page.locator("#map .leaflet-popup-close-button").boundingBox();
  expect(wrap.x).toBeGreaterThanOrEqual(frame.x);
  expect(wrap.x + wrap.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(close.x + close.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(close.width).toBeGreaterThanOrEqual(40);
  await page.keyboard.press("Escape");
  await expect(page.locator("#map .leaflet-popup")).toHaveCount(0);
  await pin.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#map .leaflet-popup")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement.closest(".leaflet-popup") !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#map .leaflet-popup")).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.classList.contains("pin-icon"))).toBe(true);
  await expect(page.locator("#map .leaflet-control-attribution a").first()).toHaveAttribute(
    "title",
    "Leaflet-Website öffnen",
  );
});

// The tab lives in the address only (#view=calendar, replaceState): a reload keeps it, a fresh start
// (the installed app's start_url, a plain link) opens on Liste – nothing remembers it in localStorage.
test("a reload keeps the tab; a fresh start opens on Liste", async ({ page }) => {
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(page).toHaveURL(/#view=calendar$/);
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
      expect(await barOnScreen(page), `${name} at ${width}`).toBe(true);
      // Every tab is a full target: 44 px or more each way.
      const box = await tab(page, name).boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    // At the end of the list the bar still covers nothing: the page ends above it.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator("#foot .end-info")).toBeInViewport();
    const end = await page.locator("#foot").boundingBox();
    const bar = await page.locator("#tabbar").boundingBox();
    expect(end.y + end.height).toBeLessThanOrEqual(bar.y);
  }
});

test("switching tabs adds no history entry; the tab is in the address", async ({ page }) => {
  const entries = await page.evaluate(() => history.length);
  for (const name of ["calendar", "map", "plan", "list", "calendar"]) await tab(page, name).click();
  await expect(page).toHaveURL(/#view=calendar$/);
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

// The installed iPhone app draws under the home indicator (viewport-fit=cover): the bar's buttons sit
// above it, the bar's own background runs down to the edge. CDP emulates the insets (both projects are
// Chromium); the iPhone check on a real device follows the release (PLAN §0.6).
test("with the safe-area insets of an iPhone the tabs sit above the home indicator", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 47, bottom: 34, left: 0, right: 0 },
  });
  await page.reload();
  await expect(page.locator("#list .show").first()).toBeVisible();
  const vh = await page.evaluate(() => innerHeight);
  const bar = await page.locator("#tabbar").boundingBox();
  expect(Math.round(bar.y + bar.height)).toBe(vh);
  for (const name of ["list", "map", "calendar", "plan"]) {
    const b = await tab(page, name).boundingBox();
    expect(b.y + b.height).toBeLessThanOrEqual(vh - 34 + 0.5);
  }
  // The toasts dock above the bar too (the undo toast after «Entfernen» is one): their offset counts the inset.
  const dock = await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.height = "var(--dock)";
    document.body.append(d);
    const h = d.getBoundingClientRect().height;
    d.remove();
    return h;
  });
  expect(Math.abs(dock - bar.height)).toBeLessThanOrEqual(1.5); // the bar adds its 1 px top border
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
