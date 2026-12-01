// Festivals (design/festival-spec.md, story S8): the card with its range strip and LÄUFT pill, «Festival ·
// 3 Tage», the line-up by day with «Tag offen» in the show sheet, «Line-up folgt» and Was → Festival (S9).
// A fixture of its own: two festivals and one concert, dates relative to the fixed «today» of helpers.js
// (the page's clock is set to it).
const {
  test,
  expect,
  TODAY,
  NOW,
  iso,
  plusDays,
  useClock,
  results,
  openShow,
  openFilter,
  pickWas,
} = require("./helpers");

// The last day of next month: a festival from there reaches into the month after (it stays in its start month).
const lastOfNext = () => new Date(TODAY.getFullYear(), TODAY.getMonth() + 2, 0);
const place = { venue: "Dachstock", city: "Bern", canton: "BE", lat: 46.953, lon: 7.4407 };
const base = { url: "https://example.org/fest", source_url: "https://example.org/lineup", ...place };

function fixture() {
  const runStart = TODAY;
  const later = lastOfNext();
  return [
    {
      ...base,
      id: `${iso(runStart)}-sunsplash-bern`,
      date: iso(runStart),
      end_date: iso(plusDays(2)),
      time: "14:00",
      title: "Sunsplash",
      acts: ["Dub Inc", "Mellow Mood", "Alborosie", "Jah9", "Iration", "Jah Prayzah", "Kabaka Pyramid"],
      days: {
        [iso(runStart)]: ["DUB INC.", "Mellow Mood"],
        [iso(plusDays(1))]: ["Alborosie", "Jah9"],
        [iso(plusDays(2))]: ["Kabaka Pyramid"],
      },
      genres: ["festival", "reggae", "dub"],
    },
    {
      ...base,
      id: `${iso(plusDays(3))}-roots-night-bern`,
      date: iso(plusDays(3)),
      time: "20:30",
      title: "Roots Night",
      acts: ["Roots Night"],
      genres: ["reggae"],
    },
    {
      ...base,
      id: `${iso(later)}-lake-splash-bern`,
      date: iso(later),
      end_date: iso(new Date(later.getFullYear(), later.getMonth(), later.getDate() + 2)),
      title: "Lake Splash",
      acts: [],
      genres: ["festival", "ska"],
    },
  ];
}

test.beforeEach(async ({ page }) => {
  await useClock(page);
  await page.route("**/data/shows.json", (route) =>
    route.fulfill({ json: { updated: NOW.toISOString(), source: "scraper", shows: fixture() } }),
  );
  await page.goto("/");
  await expect(page.locator("#list .show").first()).toBeVisible();
});

test("a running festival is a card of its own: its range strip with LÄUFT, «Festival · 3 Tage»", async ({
  page,
}) => {
  const [run] = fixture();
  const card = page.locator(`#list section.day.festival:has([data-id="${run.id}"])`);
  await expect(card).toHaveCount(1);
  await expect(card.locator(".day-shows .show")).toHaveCount(1); // never grouped with the day's shows
  await expect(card).toHaveAttribute("data-date", run.date);
  const strip = card.locator(".day-strip");
  await expect(strip.locator(".now.live")).toHaveText("Läuft");
  await expect(card.getByRole("heading", { level: 3 })).toHaveAccessibleName(/^Läuft, .+ bis .+$/);
  await expect(card.locator(".kind.festival")).toHaveText("Festival · 3 Tage");
  await expect(card.locator(".show")).toHaveClass(/\bfestival\b/);
  await expect(card.locator("button.row")).toHaveAccessibleName(
    /^Sunsplash, Festival · 3 Tage, 14:00, Dachstock, Bern$/,
  );
  // The card: surface plate and the tricolour top edge; no watermark any more.
  expect(await card.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(34, 28, 23)"); // --surface
  expect(await card.evaluate((e) => getComputedStyle(e, "::after").backgroundImage)).toBe("none");
});

test("the sheet shows the line-up by day with «Tag offen»", async ({ page }) => {
  const [run] = fixture();
  const sheet = await openShow(page, run.id);
  await expect(sheet.locator(".show-when .sr")).toHaveText(/^Läuft, .+–.+ · Festival · 3 Tage$/);
  const days = sheet.locator(".lineup-days");
  await expect(days.locator("dt")).toHaveCount(4);
  await expect(days.locator("dt").last()).toHaveText("Tag offen");
  // «DUB INC.» in days matches «Dub Inc» in acts; Iration and Jah Prayzah sit in no day.
  await expect(days.locator("dd").first()).toHaveText("DUB INC. · Mellow Mood");
  await expect(days.locator("dd").last()).toHaveText("Iration · Jah Prayzah");
  // In the list the row shows a preview of the acts on one line.
  await page.keyboard.press("Escape");
  await expect(page.locator(`#list .show[data-id="${run.id}"] .row-acts`)).toHaveText(/^mit .+ \+\d+$/);
});

test("a festival without acts says «Line-up folgt», in the row and in the sheet; no ghost rows", async ({
  page,
}) => {
  const later = fixture()[2];
  const card = page.locator(`#list section.day.festival:has([data-id="${later.id}"])`);
  await expect(card.locator(".row-acts")).toHaveText("Line-up folgt");
  // The strip names the range: «Mo 30. Nov. – Mi 2. Dez.» (or «Fr 4.–So 6. Dez.» within a month).
  await expect(card.locator(".strip-day")).toHaveText(
    new RegExp(`^\\S+ ${Number(later.date.slice(8))}\\..*–.+$`),
  );
  await expect(page.locator("#list .ghost")).toHaveCount(0);
  // The festival sits in its start month only.
  await expect(page.locator("#list h2.month")).toHaveCount(2);
  const sheet = await openShow(page, later.id);
  await expect(sheet.locator(".lineup-soon")).toHaveText("Line-up folgt");
});

// Festival is in the first visit's Art (Konzert + Festival, 2026-12-01): Konzert out leaves the festivals.
test("Was → Festival filters to the festivals and back (S9)", async ({ page }) => {
  await expect(page.locator("#list .show")).toHaveCount(3);
  const sheet = await openFilter(page, "what");
  const chip = sheet.locator('[data-was="art"][data-value="festival"]');
  const concert = sheet.locator('[data-was="art"][data-value="concert"]');
  await expect(chip.locator("small")).toHaveText(", 2 Shows");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(concert).toHaveAttribute("aria-pressed", "true");
  await concert.click();
  await expect(concert).toHaveAttribute("aria-pressed", "false");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await sheet.locator(".was-show").click();
  await expect(page.locator("#list .show")).toHaveCount(2);
  await expect(page.locator("#list .show:not(.festival)")).toHaveCount(0);
  await expect(results(page)).toHaveText("2 Shows · Festival");
  await pickWas(page, { art: "" });
  await expect(page.locator("#list .show")).toHaveCount(3);
});
