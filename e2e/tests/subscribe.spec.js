// The calendar feeds after the subscribe sticker (PLAN A7): the Info sheet offers three plain links,
// «Apple/Outlook · Google · Adresse kopieren», built from the feed next to the page; «Adresse kopieren» puts
// the https feed address on the clipboard. Desktop: the clipboard is read back in Chromium. The Kalender tab
// is a date picker since S10: the one feed entry lives in Info.
const { test, expect } = require("@playwright/test");
const { useFixture, openList, tab, openInfo } = require("./helpers");

const google = (feed) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}`;
const webcal = (feed) => feed.replace(/^https?:/, "webcal:");

test("the Info sheet offers Apple/Outlook · Google · Adresse kopieren", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "desktop (the clipboard check)");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await useFixture(page);
  await openList(page);
  const feed = new URL("jahgenda.ics", page.url()).href;

  const info = await openInfo(page);
  const sub = info.locator(".info-sub");
  await expect(sub).toHaveText("Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren");
  await expect(sub.locator('[data-sub="apple"]')).toHaveAttribute("href", webcal(feed));
  await expect(sub.locator('[data-sub="google"]')).toHaveAttribute("href", google(feed));
  await expect(sub.locator('[data-sub="google"]')).toHaveAttribute("target", "_blank");
  const copy = sub.locator('[data-sub="copy"]');
  await copy.click();
  await expect(copy).toHaveText("Kopiert");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(feed);
  await expect(copy).toHaveText("Adresse kopieren", { timeout: 4000 });
  await info.locator(".sheet-close").click();
  await expect(info).toBeHidden();
});

// The canton filter is gone (S9): with a region chosen, Info still offers the feed of all shows.
test("the Kalender tab has no feed links: the one feed entry is in Info, all shows", async ({ page }) => {
  await useFixture(page);
  await page.goto("/#wo=bern");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(page.locator("#calendar [data-sub], #calendar .cal-subscribe")).toHaveCount(0);
  const info = await openInfo(page);
  const feed = new URL("jahgenda.ics", page.url()).href;
  await expect(info.locator('.info-sub [data-sub="apple"]')).toHaveAttribute("href", webcal(feed));
  await expect(info.locator('.info-sub [data-sub="google"]')).toHaveAttribute("href", google(feed));
  await expect(info.locator(".info-sub")).not.toContainText("jahgenda-BE");
});
