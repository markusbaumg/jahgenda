// Meine Shows: star → toolbar counter → own list → .ics export. Sharing is cut (2026-11-30): the list has
// no Teilen / Link / «Alle merken», and an old list link (#m=…, #mine=…) goes silent.
const { test, expect } = require("@playwright/test");
const { FIXTURE, useFixture, openList, tab } = require("./helpers");

test("marks a show, filters to it and exports .ics; the list offers no sharing", async ({
  page,
  isMobile,
}) => {
  await useFixture(page);
  await openList(page);
  const row = page.locator("#list .show").first();
  const star = row.locator(".act.star");
  if (!isMobile) await row.hover(); // desktop reveals the actions on hover
  // The ★ is always in the toolbar: muted and «disabled» until something is marked.
  const toggle = page.locator("#toggle-mine");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveClass(/empty/);
  await expect(toggle).toHaveAttribute("aria-disabled", "true");
  await expect(toggle.locator("b")).toHaveText("0");

  await star.click();
  await expect(row).toHaveClass(/interested/);
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await expect(star.locator(".lbl")).toHaveText("Gemerkt: Interessiert");
  await expect(toggle).not.toHaveClass(/empty/);
  await expect(toggle.locator("b")).toHaveText("1");

  // The state is a two-segment toggle inside the marked row (the star never cycles: a second tap un-marks).
  const seg = row.locator(".mark-seg");
  await expect(seg.locator('[data-state="interested"]')).toHaveAttribute("aria-pressed", "true");
  await seg.locator('[data-state="going"]').click();
  await expect(row).toHaveClass(/going/);
  await expect(seg.locator('[data-state="going"]')).toHaveAttribute("aria-pressed", "true");
  await expect(star.locator(".lbl")).toHaveText("Gemerkt: Ich gehe");

  // ★ in the toolbar opens the Mein Plan tab (until S8 the marked list).
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(tab(page, "plan")).toHaveAttribute("aria-current", "page");
  const panel = page.locator("#mine-panel");
  await expect(panel).toBeVisible();
  await expect(page.locator("#list .show")).toHaveCount(1);
  await expect(page.locator("#list-title")).toHaveText(/^Meine Shows/);

  // The panel is the .ics export alone: no Teilen, no WhatsApp link, no Link, no «Alle merken», no note.
  await expect(panel.locator(".act")).toHaveCount(1);
  await expect(
    panel.locator('[data-mine="share"], [data-mine="link"], [data-mine="take"], #mine-wa'),
  ).toHaveCount(0);
  await expect(panel.locator(".mine-note")).toHaveCount(0);
  await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
  await expect(page).not.toHaveURL(/[#&](m|mine)=/); // nothing writes a #m= link any more (only #view=plan)

  // .ics export of the own list.
  const download = page.waitForEvent("download");
  await panel.locator('[data-mine="ics"]').click();
  expect((await download).suggestedFilename()).toBe("meine-shows.ics");
});

test("the per-show calendar button downloads one .ics", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone's inline action is covered in phone.spec.js");
  await useFixture(page);
  await openList(page);
  const row = page.locator("#list .show").first();
  await row.hover();
  const download = page.waitForEvent("download");
  await row.locator('[data-act="cal"]').click();
  expect((await download).suggestedFilename()).toMatch(/\.ics$/);
});

// A fragment navigation leaves Mein Plan for the plain list; the old list link goes silent: the plain
// agenda, no note, the m= part gone from the address bar.
test("an old #m= link tapped while in Meine Shows goes silent: the plain list, no note", async ({
  page,
  isMobile,
}) => {
  await useFixture(page);
  await openList(page);
  const row = page.locator("#list .show").first();
  if (!isMobile) await row.hover();
  await row.locator(".act.star").click();
  await page.click("#toggle-mine");
  await expect(page.locator("body")).toHaveClass(/list-mode/);
  await page.evaluate(() => {
    location.hash = "#m=zzzzzzzi,yyyyyyyg"; // a friend's old link, tapped in this tab
  });
  await expect(page).not.toHaveURL(/#/);
  await expect(page.locator("body")).not.toHaveClass(/list-mode/);
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.upcoming);
  await expect(page.locator(".link-note")).toBeHidden();
  await expect(page.locator("#mine-panel")).toBeHidden();
});

// Like any hash that arrives on the open page, what is left of the link applies; the list part does not.
test("an old list link arriving on the open page is stripped; #mine=…&view=map opens the map", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  const first = await page.locator("#list .show").first().getAttribute("data-id");
  await page.fill("#q", "Ska");
  await expect(page).toHaveURL(/#q=Ska$/);
  await page.evaluate((h) => (location.hash = h), `mine=${encodeURIComponent(first)}:i&view=map`);
  await expect(page).toHaveURL(/\/#view=map$/);
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(page.locator("#q")).toHaveValue(""); // a link arriving on the open page starts afresh
  await expect(page.locator("body")).not.toHaveClass(/list-mode/);
  await expect(page.locator(".link-note")).toBeHidden();
});
