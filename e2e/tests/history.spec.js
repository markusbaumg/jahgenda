// Back button: closes an open sheet – a filter sheet, the show sheet too, also over the calendar – and never leaves
// the site with an overlay still open (the reflex on phones). The tabs add no entry (PLAN S7); a sheet that leads to
// another tab does (a step: Back comes back to the sheet).
const {
  test,
  expect,
  useFixture,
  openList,
  tab,
  openInfo,
  showSheet,
  openShow,
  openFilter,
  filterClosed,
  pickWo,
  fixtureShows,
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
  await expect(page).toHaveURL(/#wo=bern&art=concert,festival$/);
  await expect(page.locator("#list .show")).toHaveCount(2);
  // Closing with ✕ pops the entry again: one Back now leaves (the entry count is back to the start).
  const when = await openFilter(page, "when");
  await when.locator(".sheet-close").click();
  await filterClosed(page, "when");
  await expect(page).toHaveURL(/#wo=bern&art=concert,festival$/);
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
  await expect(page).toHaveURL(/#art=concert,festival&view=calendar$/); // the tab travels in the hash, like the filters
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

// A sheet that leads to another tab – «Auf der Karte zeigen», «Bestimmter Tag?» – is a step, not a tab switch:
// Back (and the app's own «‹ Zurück» on that tab, the installed app's only way back) comes back to where it
// was – the tab under the sheet, the rows where they were, that sheet open again –, the next Back closes the
// sheet, and the one after leaves. (It once left the site at once: on an iPhone there was no way back.)
const overlayEntry = (page) =>
  expect.poll(() => page.evaluate(() => (history.state && history.state.overlay) || "")).toMatch(/^sheet:/);
const stepBack = (page) => page.locator("#views .step-back");
// The row's place on screen, once it rests: a list drawn anew slides its first rows in (.enter, 6 px).
const topOf = (locator) =>
  locator.evaluate(async (e) => {
    const host = e.closest(".show") || e;
    await Promise.all(host.getAnimations().map((a) => a.finished.catch(() => {})));
    return Math.round(e.getBoundingClientRect().top);
  });

test("Back after «Auf der Karte zeigen» brings the show back over the list, where it was; then it closes, then Back leaves", async ({
  page,
}) => {
  const id = fixtureShows().find((s) => s.title === "Rocksteady Social").id; // a row further down the list
  const row = page.locator(`#list .show[data-id="${id}"] .row`);
  await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const sheet = await openShow(page, id);
  const at = await topOf(row);
  await sheet.locator('[data-act="map"]').click();
  await expect(sheet).toBeHidden();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/#art=concert,festival&view=map$/);
  await page.goBack();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName("Rocksteady Social");
  await expect(page).not.toHaveURL(/view=/);
  await overlayEntry(page);
  // The second Back closes the sheet: the focus is on the row, which is where it was.
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(row).toBeFocused();
  expect(Math.abs((await topOf(row)) - at)).toBeLessThanOrEqual(2);
  await onSite(page);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("Karte after «Auf der Karte zeigen»: «‹ Zurück zur Show» does what Back does; a tab tap lets it go", async ({
  page,
}) => {
  let sheet = await openShow(page, 0);
  await expect(stepBack(page)).toBeHidden();
  await sheet.locator('[data-act="map"]').click();
  const back = page.getByRole("button", { name: "Zurück zur Show" });
  await expect(back).toBeVisible();
  await expect(back).toHaveText("‹ Zurück zur Show");
  await back.click();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await expect(stepBack(page)).toBeHidden();
  await overlayEntry(page);
  await sheet.locator(".sheet-close").click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("#list .show").first().locator(".row")).toBeFocused();
  await expect.poll(() => page.evaluate(() => (history.state && history.state.overlay) || "")).toBe("");
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
  // A tab tap on Karte is the visitor's own way on: the «Zurück» goes (Back still comes back to the show).
  await openList(page);
  sheet = await openShow(page, 0);
  await sheet.locator('[data-act="map"]').click();
  await expect(back).toBeVisible();
  await tab(page, "calendar").click();
  await tab(page, "map").click();
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(stepBack(page)).toBeHidden();
  await page.goBack();
  await expect(sheet).toBeVisible();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
});

// On Karte the steps stack like sheets: a pin's venue sheet and a show sheet on it close first, then Back
// comes back to the show «Auf der Karte zeigen» came from.
test("after «Auf der Karte zeigen», Back walks back through the venue sheet and the show sheet on Karte", async ({
  page,
}) => {
  const sheet = await openShow(page, 0); // Roots Night, Dachstock
  await sheet.locator('[data-act="map"]').click();
  await expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 20_000 });
  await page.locator('#map .pin-icon[aria-label^="Dachstock"]').click();
  const venue = page.locator("dialog.sheet-venue");
  await expect(venue).toBeVisible();
  await overlayEntry(page);
  const own = await page.evaluate(() => history.state.overlay);
  await venue.locator(".show .row", { hasText: "Next Month Reggae" }).click();
  await expect(sheet).toHaveAccessibleName("Next Month Reggae");
  await expect.poll(() => page.evaluate(() => (history.state && history.state.overlay) || "")).not.toBe(own);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(venue).toBeVisible();
  await page.goBack();
  await expect(venue).toBeHidden();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(stepBack(page)).toBeVisible();
  await page.goBack();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await overlayEntry(page);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await onSite(page);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

// Kalender and Mein Plan: Back comes back to that tab – the picked day, the card – with the show open again.
test("Back after «Auf der Karte zeigen» from Kalender or Mein Plan comes back there, the show open again", async ({
  page,
}) => {
  const sheet = showSheet(page);
  await tab(page, "calendar").click();
  const today = page.locator("#calendar .cal-cell.today");
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  const calRow = page.locator("#calendar .cal-day .show .row").first();
  await calRow.click();
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await overlayEntry(page);
  await sheet.locator('[data-act="map"]').click();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await expect(page).toHaveURL(/#art=concert,festival&view=calendar$/);
  await overlayEntry(page);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await expect(calRow).toBeFocused();

  // Mein Plan: the card's sheet comes back over the tab, and closing it hands the focus to the card.
  await calRow.click();
  await sheet.locator('[data-act="plan"]').click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await tab(page, "plan").click();
  const card = page.locator(".plan-card .card-open");
  await card.click();
  await overlayEntry(page);
  await sheet.locator('[data-act="map"]').click();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(tab(page, "plan")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await overlayEntry(page);
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(card).toBeFocused();
  await onSite(page);
});

// «Bestimmter Tag? Im Kalender wählen» in the Wann sheet is the same kind of step.
test("Back after «Bestimmter Tag?» brings the Wann sheet back over the list; «‹ Zurück» on Kalender too", async ({
  page,
}) => {
  const when = page.locator("dialog.sheet-when");
  for (const how of ["Back", "Zurück"]) {
    await openFilter(page, "when");
    await when.locator("[data-wann-calendar]").click();
    await expect(when).toBeHidden();
    await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#calendar .cal-grid")).toBeVisible();
    await expect(page).toHaveURL(/#art=concert,festival&view=calendar$/);
    const back = page.getByRole("button", { name: "Zurück", exact: true });
    await expect(back).toBeVisible();
    if (how === "Back") await page.goBack();
    else await back.click();
    await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
    await expect(when).toBeVisible();
    await expect(page).not.toHaveURL(/view=/);
    await overlayEntry(page);
    await page.goBack();
    await expect(when).toBeHidden();
    await expect(page.locator("#toggle-when")).toBeFocused();
    await onSite(page);
  }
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
