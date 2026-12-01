// Back button: closes an open sheet – a filter sheet, the show sheet too, also over the calendar – and never leaves
// the site with an overlay still open (the reflex on phones). The tabs add no entry (PLAN S7).
const { test, expect } = require("@playwright/test");
const {
  useFixture,
  openList,
  tab,
  openInfo,
  showSheet,
  openShow,
  openFilter,
  filterClosed,
  pickWo,
} = require("./helpers");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await page.goto("about:blank"); // a real previous entry, so "leaving the site" would be observable
  await openList(page);
});

const onSite = async (page) => expect(page).toHaveURL(/127\.0\.0\.1:\d+\//);

test("Back closes the Wo sheet instead of leaving the page; a choice in a sheet adds no entry", async ({
  page,
}) => {
  await openFilter(page, "where");
  await page.goBack();
  await expect(page.locator("dialog.sheet-where")).toBeHidden();
  await onSite(page);
  await expect(page.locator("#list .show").first()).toBeVisible();
  // A tap on a region closes the sheet and filters; the hash follows the filters on the entry below.
  await pickWo(page, "bern");
  await expect(page).toHaveURL(/#wo=bern$/);
  await expect(page.locator("#list .show")).toHaveCount(2);
  // Closing with ✕ pops the entry again: one Back now leaves (the entry count is back to the start).
  const when = await openFilter(page, "when");
  await when.locator(".sheet-close").click();
  await filterClosed(page, "when");
  await expect(page).toHaveURL(/#wo=bern$/);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// There are no jumps between tabs (S10): a row under the calendar opens the show sheet where it is, over the
// calendar, and Back closes only that sheet – the calendar keeps its month and the picked day.
test("a row under the calendar opens the show sheet over it; Back closes the sheet, the picked day stays", async ({
  page,
}) => {
  await tab(page, "calendar").click();
  const today = page.locator("#calendar .cal-cell.today");
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await page.locator("#calendar .cal-day .show .row").first().click();
  await expect(showSheet(page)).toBeVisible();
  await expect(showSheet(page)).toHaveAccessibleName("Roots Night");
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  await page.goBack();
  await expect(showSheet(page)).toBeHidden();
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#calendar .cal-day .show .row").first()).toBeFocused();
  await expect(page).toHaveURL(/#view=calendar$/); // the tab travels in the hash, like the filters
  // Neither the tab nor the sheet left an entry behind: one more Back leaves.
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// On Karte a pin's venue sheet and a show sheet on top of it are two sheets: Back closes the top one, then
// the other; the map stays, and the next Back leaves. (Leaflet comes from the net.)
test("Karte: Back closes the show sheet, then the venue sheet; the map stays", async ({ page }) => {
  await page.evaluate(() => location.replace("#q=Dachstock&view=map")); // in place of the list's entry
  await page.reload();
  await expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 20_000 });
  await page.locator("#map .pin-icon").click();
  const venue = page.locator("dialog.sheet-venue");
  await expect(venue).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  const own = await page.evaluate(() => history.state.overlay);
  await venue.locator(".show .row").first().click();
  await expect(showSheet(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (history.state && history.state.overlay) || "")).not.toBe(own);
  await page.goBack();
  await expect(showSheet(page)).toBeHidden();
  await expect(venue).toBeVisible();
  await page.goBack();
  await expect(venue).toBeHidden();
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await onSite(page);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// «Auf der Karte zeigen» closes the show sheet (its entry goes) and switches the tab (which adds none).
test("«Auf der Karte zeigen» leaves no Back step behind", async ({ page }) => {
  const sheet = await openShow(page, 0);
  await sheet.locator('[data-act="map"]').click();
  await expect(sheet).toBeHidden();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/#view=map$/);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// The tabs are the app's places, not steps: switching adds no Back entry (the installed iPhone app has no
// Back button, and Back on Android would walk through every tab tapped). Back leaves from any tab.
test("a tab switch adds no Back step", async ({ page }) => {
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await tab(page, "map").click();
  await expect(page.locator("#map-view")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// Mein Plan is a tab: no entry of its own, so Back leaves. A sheet opened on it – a card's show sheet, the
// Info sheet – is closed by Back first, and the tab stays.
test("Mein Plan: Back closes a sheet first, the tab itself adds no entry", async ({ page }) => {
  const sheet = await openShow(page, 0);
  await sheet.locator('[data-act="plan"]').click();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await tab(page, "plan").click();
  await expect(page.locator(".plan-card")).toHaveCount(1);
  // The card's show sheet.
  await page.locator(".plan-card .card-open").click();
  await expect(sheet).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (history.state && history.state.overlay) || ""))
    .toMatch(/^sheet:/);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(tab(page, "plan")).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".plan-card .card-open")).toBeFocused();
  // The Info sheet over Mein Plan: Back closes the sheet, the tab stays; the next Back leaves.
  await openInfo(page);
  await page.goBack();
  await expect(page.locator("dialog.sheet-info")).toBeHidden();
  await expect(page.locator(".plan-card")).toHaveCount(1);
  await onSite(page);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});
