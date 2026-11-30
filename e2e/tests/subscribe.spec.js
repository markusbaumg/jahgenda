// The calendar feeds after the subscribe sticker (PLAN A7): the footer and the Kalender view offer three
// plain links, «Apple/Outlook · Google · Adresse kopieren», built from the feed next to the page; «Adresse
// kopieren» puts the https feed address on the clipboard. Desktop: the clipboard is read back in Chromium.
const { test, expect } = require("@playwright/test");
const { useFixture, openList } = require("./helpers");

const google = (feed) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}`;
const webcal = (feed) => feed.replace(/^https?:/, "webcal:");

test("the footer and the Kalender offer Apple/Outlook · Google · Adresse kopieren", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "desktop (the clipboard check)");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await useFixture(page);
  await openList(page);
  const feed = new URL("jahgenda.ics", page.url()).href;

  const foot = page.locator("#foot .foot-sub");
  await expect(foot).toHaveText("Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren");
  await expect(foot.locator('[data-sub="apple"]')).toHaveAttribute("href", webcal(feed));
  await expect(foot.locator('[data-sub="google"]')).toHaveAttribute("href", google(feed));
  await expect(foot.locator('[data-sub="google"]')).toHaveAttribute("target", "_blank");
  const copy = foot.locator('[data-sub="copy"]');
  await copy.click();
  await expect(copy).toHaveText("Kopiert");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(feed);
  await expect(copy).toHaveText("Adresse kopieren", { timeout: 4000 });

  await page.locator('#view-switch [data-view="calendar"]').click();
  const cal = page.locator("#calendar .cal-subscribe");
  await expect(cal).toHaveText("Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren");
  await expect(cal.locator('[data-sub="apple"]')).toHaveAttribute("href", webcal(feed));
  await expect(cal.locator('[data-sub="google"]')).toHaveAttribute("href", google(feed));
});

test("with one canton chosen, the Kalender offers that canton's feed", async ({ page }) => {
  await useFixture(page);
  await page.goto("/#wo=BE");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await page.locator('#view-switch [data-view="calendar"]').click();
  const cal = page.locator("#calendar .cal-subscribe");
  const feed = new URL("jahgenda-BE.ics", page.url()).href;
  await expect(cal.locator(".sub-lead")).toHaveText("Shows in Bern abonnieren:");
  await expect(cal.locator('[data-sub="apple"]')).toHaveAttribute("href", webcal(feed));
  await expect(cal.locator('[data-sub="google"]')).toHaveAttribute("href", google(feed));
  // The footer keeps the feed of all shows.
  await expect(page.locator('#foot [data-sub="apple"]')).toHaveAttribute(
    "href",
    webcal(new URL("jahgenda.ics", page.url()).href),
  );
});
