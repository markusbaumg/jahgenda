// Rows and day groups (PLAN §3.1 A, story S8): a show in the list is plain text with one tap target – one
// <button> per row that opens the show sheet; no action line, no star, the crest a decoration. The day strip
// is an h3 read in full, the month an h2 read in normal case, a planned row gets a gold edge and ✓, a show
// that is no concert gets its type tag, the acts sit on one muted line.
const { test, expect } = require("@playwright/test");
const {
  FIXTURE,
  TODAY,
  iso,
  plusDays,
  show,
  useFixture,
  openList,
  showSheet,
  seedPlan,
} = require("./helpers");
const { shortId } = require("../../src/lib/hash.js");

// The Sunday of the coming (or running) weekend: a show there has a weekend strip on any test day.
const sunday = () => plusDays((7 - TODAY.getDay()) % 7);
// The coming (or running) weekend, Friday to Sunday, as YYYY-MM-DD (src/lib/dates.js weekendRange).
const weekendDays = () => {
  const d = TODAY.getDay();
  const fri = d === 0 ? -2 : 5 - d;
  return [0, 1, 2].map((i) => iso(plusDays(fri + i)));
};

const DUBTOPIA = {
  ...show(plusDays(4), "Dubtopia", "Dachstock", ["dub", "soundsystem"], "22:30"),
  type: "soundsystem",
  acts: ["Dubtopia", "Famos175", "Bloody Soundsystem", "Ruffy", "Speedee"],
};

test("day strips: HEUTE on today's, an h3 read in full, «Dieses Wochenende» only on the weekend's days", async ({
  page,
}) => {
  await useFixture(page, { extra: [show(sunday(), "Sunday Dub", "Dachstock", ["dub"])] });
  await openList(page);
  const today = page.locator("#list .day.today");
  await expect(today.locator(".day-strip .now")).toHaveText("Heute");
  await expect(today.getByRole("heading", { level: 3 })).toHaveAccessibleName(
    /^Heute, [A-Z][a-z]+, \d{1,2}\. [A-ZÄÖÜ][a-zäöü]+( – Dieses Wochenende)?$/,
  );
  // The rows of a day sit in a list: Roots Night, and on a Sunday the Sunday Dub too.
  await expect(today.getByRole("list").getByRole("listitem")).toHaveCount(TODAY.getDay() === 0 ? 2 : 1);
  const weekend = weekendDays();
  for (const day of await page.locator("#list .day:not(.festival)").all()) {
    const date = await day.getAttribute("data-date");
    const on = weekend.includes(date);
    await expect(day.locator(".strip-weekend"), date).toHaveCount(on ? 1 : 0);
    if (on) {
      await expect(day.locator(".strip-weekend")).toHaveText("Dieses Wochenende");
      await expect(day.getByRole("heading", { level: 3 })).toHaveAccessibleName(/ – Dieses Wochenende$/);
    }
  }
  // The weekday is red on Friday to Sunday (the mock), muted on the other days.
  const sun = page.locator(`#list .day[data-date="${iso(sunday())}"] .dow`);
  await expect(sun).toHaveClass(/\bwe\b/);
  expect(await sun.evaluate((e) => getComputedStyle(e).color)).toBe("rgb(255, 122, 110)"); // --red-text
  // No weekend rule, no ghost rows, no hairline any more.
  await expect(page.locator("#list .rule-weekend, #list .ghost, #list .month.stuck")).toHaveCount(0);
});

test("the month is an h2 read in normal case («Oktober 2026», never «OKTOBER 2026») and does not stick", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  const month = page.locator("#list h2.month").first();
  await expect(month).toHaveAccessibleName(/^[A-ZÄÖÜ][a-zäöü]+ \d{4}$/);
  expect(await month.evaluate((e) => getComputedStyle(e).position)).toBe("static");
  // Chromium puts text-transform into the tree a screen reader gets: read it over CDP.
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const headings = nodes.filter((n) => n.role?.value === "heading").map((n) => n.name?.value || "");
  expect(headings.filter((h) => /^[A-ZÄÖÜ][a-zäöü]+ \d{4}$/.test(h)).length).toBeGreaterThan(0);
  expect(headings.filter((h) => /^[A-ZÄÖÜ]{3,} \d{4}$/.test(h))).toEqual([]);
  // The day strips stick under the filter bar.
  expect(
    await page
      .locator("#list .day-strip")
      .first()
      .evaluate((e) => getComputedStyle(e).position),
  ).toBe("sticky");
});

test("one tab stop per row: a button named by title, time, venue and town; no action line; the crest is no control", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  const rows = page.locator("#list .show");
  await expect(rows).toHaveCount(FIXTURE.upcoming);
  const stops = await rows.evaluateAll((els) =>
    els.map((li) => li.querySelectorAll("a[href], button, input, select, textarea, [tabindex]").length),
  );
  expect(stops).toEqual(Array(FIXTURE.upcoming).fill(1));
  const first = rows.first().locator("button.row");
  await expect(first).toHaveAccessibleName("Roots Night, 20:30, Dachstock, Bern");
  await expect(page.locator("#list .actions, #list .act, #list .star, #list .canton, #list a")).toHaveCount(
    0,
  );
  // ✓ and › are hidden from screen readers; the crest is an image without a name inside the row's button.
  await expect(rows.first().locator(".row-chev")).toHaveAttribute("aria-hidden", "true");
  const crest = rows.first().locator("img.crest");
  await expect(crest).toHaveAttribute("alt", "");
  const box = await crest.boundingBox();
  const under = await page.evaluate(
    ([x, y]) => {
      const e = document.elementFromPoint(x, y);
      return e && e.closest("button") ? e.closest("button").className : "";
    },
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(under).toBe("row");
  // The keyboard: Tab goes from one row to the next.
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(rows.nth(1).locator("button.row")).toBeFocused();
  // A tap on the crest opens the sheet like any part of the row, and filters nothing.
  await crest.click();
  await expect(showSheet(page)).toBeVisible();
  await expect(page).not.toHaveURL(/wo=/);
});

test("a planned row: gold edge and ✓ (a marker, hidden from screen readers), «in deinem Plan» in its name", async ({
  page,
}) => {
  await useFixture(page);
  await seedPlan(page, { [`${iso(plusDays(3))}-dub-station-zurich`]: "going" });
  await openList(page);
  const row = page.locator("#list .show.planned");
  await expect(row).toHaveCount(1);
  await expect(row.locator(".row-check")).toHaveText(/✓/);
  await expect(row.locator(".row-check")).toHaveAttribute("aria-hidden", "true");
  await expect(row.locator("button.row")).toHaveAccessibleName(/^Dub Station, .+, in deinem Plan$/);
  const edge = await row
    .locator("button.row")
    .evaluate((b) => getComputedStyle(b, "::before").backgroundColor);
  expect(edge).toBe("rgb(242, 182, 50)"); // --gold
  await expect(page.locator("#list .show:not(.planned) .row-check")).toHaveCount(0);
});

test("a soundsystem night gets its tag and the acts line «mit A, B +2» in --muted; a concert no tag", async ({
  page,
}) => {
  await useFixture(page, { extra: [DUBTOPIA] });
  await openList(page);
  const row = page.locator(`#list .show[data-id="${DUBTOPIA.id}"]`);
  await expect(row.locator(".kind.soundsystem")).toHaveText("Soundsystem");
  // The act the title already names is not repeated.
  await expect(row.locator(".row-acts")).toHaveText("mit Famos175, Bloody Soundsystem +2");
  expect(await row.locator(".row-acts").evaluate((e) => getComputedStyle(e).color)).toBe(
    "rgb(188, 174, 152)",
  );
  await expect(row.locator("button.row")).toHaveAccessibleName(
    "Dubtopia, Soundsystem, 22:30, Dachstock, Bern",
  );
  // Roots Night is a concert (no type): no tag, and its one act is its title, so no acts line.
  const roots = page.locator("#list .show").first();
  await expect(roots.locator(".kind")).toHaveCount(0);
  await expect(roots.locator(".row-acts")).toHaveCount(0);
});

test("a link to a past show opens its sheet, which says «vorbei»", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  await expect(page.locator("#list .show.past")).toHaveCount(0);
  const id = (await page.evaluate(() => fetch("data/shows.json").then((r) => r.json()))).shows[0].id;
  await page.goto(`/#${shortId(id)}`);
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName("Vergangene Show");
  await expect(sheet.locator(".show-when .sr")).toHaveText(/ · vorbei$/);
  await expect(page.locator("#past-foot")).toHaveText("↑ 1 vergangene Show anzeigen");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  // Shown on request, a past row says «vorbei» in muted text.
  await page.locator("#past-foot").click();
  const past = page.locator(`#list .show.past[data-id="${id}"]`);
  await expect(past.locator(".vorbei")).toHaveText("vorbei");
  expect(await past.locator(".row-title").evaluate((e) => getComputedStyle(e).color)).toBe(
    "rgb(188, 174, 152)",
  );
});
