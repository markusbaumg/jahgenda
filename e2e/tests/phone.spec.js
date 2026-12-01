// Phone layout (S8): a row is one tap target across the list column (a card on the month rule since the
// look of 1.12.2026) that opens the show sheet – nothing else to hit in it, the crest included; the sheet's
// buttons are finger-sized; nothing widens the page, down to 320 px.
const {
  test,
  expect,
  plusDays,
  show,
  useFixture,
  openList,
  tab,
  openShow,
  openFilter,
  search,
} = require("./helpers");

const LONG = {
  ...show(
    plusDays(2),
    "Elijah Salomon (CH) & The Very Long Name Band – Essenz Tour with Special Guests from Kingston",
    "Kaufleuten",
    ["reggae"],
  ),
  tickets: "https://example.org/tickets/elijah",
  acts: ["Akeem Garrison", "DJ Shorty", "Lagwada", "Iration Steppas Soundsystem"],
};

// Measured at rest: no entry animation under way (reduced motion) – a box read mid-slide is off.
test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await useFixture(page, { extra: [LONG] });
  await openList(page);
});

// A box read at the end of a transform animation can come back as 43.99997: a 0.05 px tolerance
// swallows that float noise but still fails a target that is really half a pixel short.
const TAP = 44 - 0.05;
const size = async (locator) => {
  const b = await locator.boundingBox();
  return [b.width, b.height];
};

test("a row is one target across the list column, at least 64 px high; a tap anywhere on it – the crest too – opens its sheet", async ({
  page,
}) => {
  const width = page.viewportSize().width;
  // The column is the month rule: the cards start and end on it (16 px from the screen edges).
  const rule = await page.locator("#list h2.month").first().boundingBox();
  expect(rule.width).toBeGreaterThanOrEqual(width - 32 - 1);
  for (const row of await page.locator("#list .show button.row").all()) {
    const b = await row.boundingBox();
    expect(Math.abs(b.x - rule.x)).toBeLessThan(1);
    expect(b.width).toBeGreaterThanOrEqual(rule.width - 1);
    expect(b.height).toBeGreaterThanOrEqual(64 - 0.05);
  }
  await expect(page.locator("#list .show .act, #list .show .actions")).toHaveCount(0);
  const first = page.locator("#list .show").first();
  await first.locator("img.crest").tap();
  await expect(page.locator("dialog.sheet-show")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
});

test("the sheet's buttons are finger-sized: Tickets full width, the plan and calendar buttons side by side (one under the other at 200 % text)", async ({
  page,
  textScale,
}) => {
  const sheet = await openShow(page, LONG.id);
  const tickets = sheet.locator('a[data-act="tickets"]');
  const plan = sheet.locator('[data-act="plan"]');
  const cal = sheet.locator('[data-act="cal"]');
  for (const b of [
    tickets,
    plan,
    cal,
    sheet.locator('[data-act="organiser"]'),
    sheet.locator('[data-act="share"]'),
  ]) {
    const [, h] = await size(b);
    expect(h).toBeGreaterThanOrEqual(TAP);
  }
  const t = await tickets.boundingBox();
  const p = await plan.boundingBox();
  const c = await cal.boundingBox();
  if (textScale === 1) {
    expect(Math.abs(p.y - c.y)).toBeLessThan(1); // one line
    expect(t.width).toBeGreaterThan(p.width + c.width);
  } else {
    // Large text (the iPhone SE project): each takes the whole line, the calendar under the plan button.
    expect(c.y).toBeGreaterThanOrEqual(p.y + p.height - 1);
    for (const b of [p, c]) expect(Math.abs(b.width - t.width)).toBeLessThan(1);
  }
  const [cw] = await size(sheet.locator(".sheet-close"));
  expect(cw).toBeGreaterThanOrEqual(TAP);
});

test("at 320 px: a long title takes two lines at most, the acts one; nothing reaches past the edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const row = page.locator(`#list .show[data-id="${LONG.id}"]`);
  const title = row.locator(".row-title");
  const lines = await title.evaluate((e) =>
    Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)),
  );
  expect(lines).toBeLessThanOrEqual(2);
  const acts = row.locator(".row-acts");
  const [ah, lh] = await acts.evaluate((e) => [
    e.getBoundingClientRect().height,
    parseFloat(getComputedStyle(e).lineHeight),
  ]);
  expect(ah).toBeLessThanOrEqual(lh + 1);
  // The chevron stays clear of the text.
  const chev = await row.locator(".row-chev").boundingBox();
  const meta = await row.locator(".row-meta").boundingBox();
  expect(meta.x + meta.width).toBeLessThanOrEqual(chev.x + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

// The hit span of a control: the vertical run of points at its centre that elementFromPoint hands to it
// (the drawn box may stay 32–36 px; the invisible extension has to make up the rest). A control out of
// sight or partly under something fixed (a sheet's lower options at 200 % text, Kalender's › half under
// the tab bar on a 375×667 screen at 200 %, where the result line sits above the month since the default
// Art of 2026-12-01) is first scrolled to the middle of its scroller.
const hitSpan = (locator) =>
  locator.evaluate((el) => {
    let r = el.getBoundingClientRect();
    const own = (y) => {
      const e = document.elementFromPoint(r.left + r.width / 2, y);
      return e && (e === el || el.contains(e));
    };
    if (![r.top + 1, r.top + r.height / 2, r.bottom - 1].every(own)) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      r = el.getBoundingClientRect();
    }
    const x = r.left + r.width / 2;
    let top = null;
    let bottom = null;
    for (let y = Math.floor(r.top) - 12; y <= Math.ceil(r.bottom) + 12; y += 0.5) {
      const e = document.elementFromPoint(x, y);
      if (e && (e === el || el.contains(e))) {
        if (top === null) top = y;
        bottom = y;
      }
    }
    return top === null ? 0 : bottom - top + 0.5;
  });
// A sub-pixel box (339.6 px) loses up to half a pixel at each edge in elementFromPoint: 43 is a full 44.
const HIT = 43;

test("the filter line, its sheets, the tabs and the calendar's › and days have a 44 px hit span on touch", async ({
  page,
}) => {
  // The line (S9): «Suche · Wann · Wo · Was», 40 px pills with a 44 px hit area.
  for (const id of ["#search-open", "#toggle-when", "#toggle-where", "#toggle-what"])
    expect(await hitSpan(page.locator(id)), id).toBeGreaterThanOrEqual(HIT);
  for (const btn of await page.locator("#tabbar button").all())
    expect(await hitSpan(btn)).toBeGreaterThanOrEqual(HIT);
  // The sheets: options, month chips, ✕.
  let sheet = await openFilter(page, "when");
  expect(await hitSpan(sheet.locator('[data-wann="today"]'))).toBeGreaterThanOrEqual(HIT);
  expect(await hitSpan(sheet.locator(".month-chips .chip").first())).toBeGreaterThanOrEqual(HIT);
  expect(await hitSpan(sheet.locator(".sheet-close"))).toBeGreaterThanOrEqual(HIT);
  await page.keyboard.press("Escape");
  sheet = await openFilter(page, "where");
  expect(await hitSpan(sheet.locator('[data-wo="tessin"]'))).toBeGreaterThanOrEqual(HIT);
  await page.keyboard.press("Escape");
  sheet = await openFilter(page, "what");
  const chips = sheet.locator(".was-chips .chip");
  expect(await hitSpan(chips.first())).toBeGreaterThanOrEqual(HIT);
  // Two chips in consecutive rows: their hit areas touch (44 px pitch) but never overlap.
  const rows = await sheet
    .locator('[data-was="art"]')
    .evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))]);
  if (rows.length > 1) expect(rows[1] - rows[0]).toBeGreaterThanOrEqual(TAP);
  expect(await hitSpan(sheet.locator(".was-show"))).toBeGreaterThanOrEqual(HIT);
  await page.keyboard.press("Escape");
  // A set search: «ska» and its ✕.
  await search(page, "ska");
  expect(await hitSpan(page.locator(".fl-clear"))).toBeGreaterThanOrEqual(HIT);
  // The calendar without the search, so it opens on today's month (it opens on the next show it lists).
  await page.locator(".fl-clear").click();
  await expect(page.locator("#search-open")).toBeVisible();
  await tab(page, "calendar").click();
  expect(await hitSpan(page.locator('#calendar [data-cal="1"]'))).toBeGreaterThanOrEqual(HIT);
  // Today in the grid's last rows (a month's end) sits under the tab bar at 390×664: measured in the open.
  const today = page.locator("#calendar .cal-month:not([inert]) .cal-cell.today");
  await today.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  expect(await hitSpan(today)).toBeGreaterThanOrEqual(HIT);
});
