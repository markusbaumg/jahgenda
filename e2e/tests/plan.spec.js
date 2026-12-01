// Mein Plan (PLAN §5.1, story S8) – replaces the star and Meine Shows: «＋ In meinen Plan» in the show sheet,
// a gold edge and ✓ on the row, the Mein-Plan tab with countdown cards («Entfernen» with Rückgängig, the
// title opens the same sheet), the tab badge = the upcoming planned shows. Storage: jahStore «marks» – any
// stored value counts (the old stars' interested / going too) – and «marks.missing»: an id missing from the
// data is kept 30 days, a past show goes 30 days after its day, an offline load prunes nothing. The count
// line says where the plan lives («nur in diesem Browser» / «nur in dieser App», A4).
const { shortId } = require("../../src/lib/hash.js");
const {
  test,
  expect,
  TODAY,
  iso,
  plusDays,
  show,
  useFixture,
  openList,
  tab,
  showSheet,
  openShow,
  seedPlan,
  search,
  asInstalledApp,
  PAST_PLANNED,
} = require("./helpers");

const ID = {
  roots: `${iso(TODAY)}-roots-night-bern`,
  dub: `${iso(plusDays(3))}-dub-station-zurich`,
  ska: `${iso(plusDays(10))}-ska-fiesta-luzern`,
  past: `${iso(plusDays(-5))}-vergangene-show-aarau`,
};
const stored = (page, key = "marks") =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`jahgenda.${k}`) || "null"), key);
const badge = (page) => tab(page, "plan").locator(".tab-badge");

test("plan and unplan in the sheet: the row's edge, the badge, storage; the first plan's toast stays past 5 s", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  await expect(badge(page)).toHaveCount(0); // hidden at 0
  const sheet = await openShow(page, ID.ska);
  const button = sheet.locator('[data-act="plan"]');
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toHaveText(/^＋\s*In meinen Plan$/);
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(button).toHaveText(/^✓\s*In deinem Plan$/);
  expect(await stored(page)).toEqual({ [ID.ska]: "interested" }); // what the old build reads too
  // The first plan: a toast inside the sheet (the page under it is inert), role=status, at least 5 s.
  const toast = sheet.locator(".toast");
  await expect(toast).toHaveText("In deinem Plan ✓ – unten unter «Mein Plan»");
  await expect(toast).toHaveAttribute("role", "status");
  await page.waitForTimeout(5200);
  await expect(toast).toBeVisible();
  await expect(badge(page)).toHaveText("1");
  await expect(tab(page, "plan")).toHaveAccessibleName("Mein Plan, 1 Show");

  await page.keyboard.press("Escape");
  const row = page.locator(`#list .show[data-id="${ID.ska}"]`);
  await expect(row).toHaveClass(/\bplanned\b/);
  await expect(row.locator(".row-check")).toBeVisible();
  // A pointer resting on a toast stops its clock (A13): the mouse of the last tap goes out of the way (at
  // 200 % text the toast is tall enough to come up under it; a finger leaves no such pointer behind).
  await page.mouse.move(0, 0);
  await expect(page.locator(".note-toast:visible")).toHaveCount(0, { timeout: 12_000 });

  // Again: out of the plan; no second first-plan toast in this visit.
  await openShow(page, ID.ska);
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(badge(page)).toHaveCount(0);
  expect(await stored(page)).toEqual({});
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(300);
  await expect(page.locator(".note-toast:visible")).toHaveCount(0);
});

test("the old stars count: interested and going are planned; a past show is in neither the tab nor the badge", async ({
  page,
}) => {
  await useFixture(page);
  await seedPlan(page, { [ID.ska]: "going", [ID.roots]: "interested", [ID.past]: "going" });
  await openList(page);
  await expect(badge(page)).toHaveText("2");
  await expect(page.locator("#list .show.planned")).toHaveCount(2);
  await tab(page, "plan").click();
  const cards = page.locator(".plan-card");
  await expect(cards).toHaveCount(2);
  // In date order, with the countdown: Heute, then in 10 days.
  await expect(cards.locator(".card-title")).toHaveText(["Roots Night", "Ska Fiesta"]);
  await expect(cards.nth(0).locator(".card-when .sr")).toHaveText(
    /^Heute · [A-Z][a-z] \d{1,2}\. \S+ · 20:30$/,
  );
  await expect(cards.nth(1).locator(".card-when .sr")).toHaveText(/^In 10 Tagen · /);
  await expect(page.locator(".plan-count")).toHaveText("2 Shows · nur in diesem Browser");
  // The past show stays in storage (pruned 30 days after its day), the old values untouched.
  expect(await stored(page)).toEqual({ [ID.ska]: "going", [ID.roots]: "interested", [ID.past]: "going" });
});

// A past planned show (helpers.js PAST_PLANNED, S11): on neither the tab nor the badge – but its link still
// opens its sheet, «vorbei», with the plan button pressed, and from there it can leave the plan.
test("a past planned show: not on the tab, not in the badge; its link opens the sheet, planned, «vorbei»", async ({
  page,
}) => {
  await useFixture(page);
  await seedPlan(page, PAST_PLANNED);
  await openList(page);
  await expect(badge(page)).toHaveText("1");
  await expect(tab(page, "plan")).toHaveAccessibleName("Mein Plan, 1 Show");
  await tab(page, "plan").click();
  await expect(page.locator(".plan-card .card-title")).toHaveText(["Dub Station"]);
  await expect(page.locator(".plan-count")).toHaveText("1 Show · nur in diesem Browser");
  await page.goto(`/#${shortId(ID.past)}`);
  const sheet = showSheet(page);
  await expect(sheet).toHaveAccessibleName("Vergangene Show");
  await expect(sheet.locator(".show-when .sr")).toHaveText(/ · vorbei$/);
  const button = sheet.locator('[data-act="plan"]');
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await stored(page)).toEqual({ [ID.dub]: "interested" });
  await expect(badge(page)).toHaveText("1"); // the coming show is still planned
});

test("pruning: a missing id is kept 30 days, a past show 30 days after its day", async ({ page }) => {
  const old = show(plusDays(-40), "Old Dub", "Dachstock", ["dub"]);
  await useFixture(page, { extra: [old] });
  await seedPlan(
    page,
    {
      [ID.roots]: "interested",
      "2026-01-01-gone-yesterday": "interested",
      "2026-01-01-gone-long": "going",
      [old.id]: "going",
    },
    { "2026-01-01-gone-long": iso(plusDays(-31)), "2026-01-01-not-planned": iso(plusDays(-3)) },
  );
  await openList(page);
  await expect(badge(page)).toHaveText("1");
  await expect
    .poll(() => stored(page))
    .toEqual({ [ID.roots]: "interested", "2026-01-01-gone-yesterday": "interested" });
  expect(await stored(page, "marks.missing")).toEqual({ "2026-01-01-gone-yesterday": iso(TODAY) });
});

test("an offline load prunes nothing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get: () => false });
  });
  const old = show(plusDays(-40), "Old Dub", "Dachstock", ["dub"]);
  await useFixture(page, { extra: [old] });
  const marks = { [ID.roots]: "interested", "2026-01-01-gone": "going", [old.id]: "going" };
  const missing = { "2026-01-01-gone": iso(plusDays(-45)) };
  await seedPlan(page, marks, missing);
  await openList(page);
  await expect(badge(page)).toHaveText("1");
  await page.waitForTimeout(500);
  expect(await stored(page)).toEqual(marks);
  expect(await stored(page, "marks.missing")).toEqual(missing);
});

test("a card's title opens the same sheet; «Entfernen» moves on and offers Rückgängig; the undo text is in the live region only while shown", async ({
  page,
}) => {
  await useFixture(page);
  await seedPlan(page, { [ID.roots]: "interested", [ID.dub]: "interested" });
  await openList(page);
  await tab(page, "plan").click();
  await expect(page.getByRole("heading", { level: 2, name: "Mein Plan" })).toBeVisible();
  const cards = page.locator(".plan-card");
  await expect(cards).toHaveCount(2);

  const open = cards.first().locator(".card-open");
  await open.click();
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName("Roots Night");
  await expect(sheet.locator('[data-act="share"]')).toBeVisible(); // «Teilen» two taps from Mein Plan (A4)
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(open).toBeFocused();

  // The card's buttons name their show for a screen reader's list of buttons.
  await expect(cards.first().locator('[data-act="remove"]')).toHaveAccessibleName("Entfernen – Roots Night");
  await cards.first().locator('[data-act="remove"]').click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator(".card-open")).toBeFocused(); // the focus moves on to the next card
  await expect(badge(page)).toHaveText("1");
  const undo = page.locator("#undo");
  await expect(undo).toBeVisible();
  await expect(undo).toContainText("«Roots Night» entfernt");
  await undo.getByRole("button", { name: "Rückgängig" }).click();
  await expect(undo).toBeHidden();
  await expect(undo).toHaveText("");
  await expect(cards).toHaveCount(2);
  await expect(badge(page)).toHaveText("2");
  expect(await stored(page)).toEqual({ [ID.roots]: "interested", [ID.dub]: "interested" });

  // The last card goes: the empty state, the focus on the heading.
  for (let i = 0; i < 2; i++) await cards.first().locator('[data-act="remove"]').click();
  await expect(page.locator(".plan-empty")).toContainText("Noch nichts geplant.");
  await expect(page.locator(".plan-empty")).not.toContainText("bleibt im Browser");
  await expect(page.locator("#plan-title")).toBeFocused();
});

test("the installed app: «nur in dieser App», and its empty state says the browser's plan stays there (A4)", async ({
  page,
}) => {
  await asInstalledApp(page);
  await useFixture(page);
  await openList(page);
  await tab(page, "plan").click();
  const empty = page.locator(".plan-empty");
  await expect(empty).toContainText("Noch nichts geplant.");
  await expect(empty).toContainText("Was du im Browser geplant hast, bleibt im Browser.");
  await tab(page, "list").click();
  const sheet = await openShow(page, 0);
  await sheet.locator('[data-act="plan"]').click();
  await page.keyboard.press("Escape");
  await tab(page, "plan").click();
  await expect(page.locator(".plan-count")).toHaveText("1 Show · nur in dieser App");
});

// Sharing is cut (2026-11-30): an old list link arriving on the open page is stripped; what is left of the
// link applies.
test("an old list link arriving on the open page is stripped; #mine=…&view=map opens the map", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  await search(page, "Ska");
  await expect(page).toHaveURL(/#q=Ska&art=concert,festival$/);
  await page.evaluate((h) => (location.hash = h), `mine=${encodeURIComponent(ID.roots)}:i&view=map`);
  await expect(page).toHaveURL(/\/#art=concert,festival&view=map$/); // no filter in it: the defaults
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(page.locator("#search-open")).toHaveAccessibleName("Suche"); // a link arriving starts afresh
  await expect(page.locator(".link-note")).toBeHidden();
  expect(await stored(page)).toBeNull(); // nothing planned by a link
});
