// Back button: closes an open panel or sheet and returns from a calendar-pill jump – never leaves the site
// with an overlay still open (the reflex on phones). The tabs add no entry (PLAN S7).
const { test, expect } = require("@playwright/test");
const { useFixture, openList, tab, openInfo } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await page.goto("about:blank"); // a real previous entry, so "leaving the site" would be observable
  await openList(page);
});

const onSite = async (page) => expect(page).toHaveURL(/127\.0\.0\.1:\d+\//);

test("Back closes the Wo panel instead of leaving the page", async ({ page }) => {
  await page.click("#toggle-where");
  await expect(page.locator("#where-panel")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#where-panel")).toBeHidden();
  await onSite(page);
  await expect(page.locator("#list .show").first()).toBeVisible();
  // Closing with × pops the entry again: one Back now leaves (the entry count is back to the start).
  await page.click("#toggle-when");
  await expect(page.locator("#when-panel")).toBeVisible();
  await page.locator("#when-panel .panel-close").click();
  await expect(page.locator("#when-panel")).toBeHidden();
  await page.waitForTimeout(200);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("Back after a calendar pill jump returns to the calendar", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone grid shows dots and lists the day below; no jump to the list");
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar")).toBeVisible();
  await page.locator("#calendar .cal-cell.today .pill").click();
  await expect(page.locator("#list")).toBeVisible();
  await expect(page).toHaveURL(/#[a-z0-9]{5,8}$/); // the short hash the share links use
  await expect(page.locator("#list .show.highlight")).toHaveCount(1);
  await page.goBack();
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/#view=calendar$/); // the tab travels in the hash, like the filters
  // The tab itself added no entry (PLAN S7): one more Back leaves.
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

// Mein Plan is a tab now (until S8 the marked list): no entry of its own, so Back leaves; ✕ and the
// Liste tab return to the list, the focus on ★ in the bar. A sheet opened on it is closed by Back first.
test("Mein Plan: Back closes a sheet first, the tab itself adds no entry", async ({ page, isMobile }) => {
  const row = page.locator("#list .show").first();
  if (!isMobile) await row.hover();
  await row.locator(".act.star").click();
  await tab(page, "plan").click();
  await expect(page.locator("body")).toHaveClass(/list-mode/);
  await expect(page.locator("#list-head")).toBeVisible();
  // The list action is the point of the view: it is on screen right after the tap, not under the bar.
  const ics = page.locator('#mine-panel [data-mine="ics"]');
  await expect(ics).toBeInViewport();
  const bar = await page.locator("#filters").boundingBox();
  const panel = await page.locator("#mine-panel").boundingBox();
  expect(panel.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  await page.click("#list-close");
  await expect(page.locator("body")).not.toHaveClass(/list-mode/);
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#list .show")).toHaveCount(6);
  await expect(page.locator("#toggle-mine")).toBeFocused();
  // The Info sheet over Mein Plan: Back closes the sheet, the tab stays; the next Back leaves.
  await tab(page, "plan").click();
  await expect(page.locator("body")).toHaveClass(/list-mode/);
  await openInfo(page);
  await page.goBack();
  await expect(page.locator("dialog.sheet-info")).toBeHidden();
  await expect(page.locator("body")).toHaveClass(/list-mode/);
  await onSite(page);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});
