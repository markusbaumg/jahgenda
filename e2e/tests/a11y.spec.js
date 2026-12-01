// Keyboard and screen-reader basics: skip links first, the filter line's controls with names that say what
// is set (A10), the focus never dropped to <body> after a reset, no tab stops on other-month calendar days, the
// tab bar and the Info sheet (S7), the rows, the show sheet, Mein Plan and the toasts (S8, A13) – and an
// axe-core pass (WCAG 2.x A/AA) over every view, so a nameless control cannot slip in again (the
// Mischpult's tabs: a11y-mischpult.spec.js).
const { test, expect } = require("@playwright/test");
const {
  useFixture,
  openList,
  axe,
  tab,
  openInfo,
  openShow,
  openFilter,
  pickWo,
  search,
  results,
  resultLine,
} = require("./helpers");

test.beforeEach(async ({ page }) => {
  await useFixture(page);
  await openList(page);
});

test("skip links are the first tab stops and jump to the agenda and the footer", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip").first()).toBeFocused();
  await expect(page.locator(".skip").first()).toHaveText("Zur Agenda");
  await page.keyboard.press("Enter");
  await expect(page.locator("#views")).toBeFocused();
  await expect(page).toHaveURL(/#views$/);
  await expect(page.locator(".link-note")).toBeHidden(); // an anchor is no stale show link
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement.closest("#list") !== null)).toBe(true);
});

// Plan S2: screen readers said «Jah genda» (two styled halves) and «REGGAE DUB SKA SCHWEIZ» run together.
test("the H1 is named «Jahgenda» and the tagline reads «Reggae, Dub, Ska, Schweiz»", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Jahgenda");
  await expect(page.locator("header .tag")).toMatchAriaSnapshot("- paragraph: Reggae, Dub, Ska, Schweiz");
  await expect(page.locator("header .tag .tri-dots")).toHaveCount(3);
  for (const dots of await page.locator("header .tag .tri-dots").all())
    await expect(dots).toHaveAttribute("aria-hidden", "true");
  // The slogan line stays, but never repeats the tagline: the pick that used to land on the first slogan
  // («Reggae, Dub & Ska in der Schweiz») now lands on the next one.
  const { slogans } = require("../../data/slogans.json");
  await page.addInitScript(() => (Math.random = () => 0));
  await page.reload();
  await expect(page.locator("#tagline")).toHaveText(slogans[1]);
});

// The names above come from the DOM text; Chromium's accessibility tree also applies text-transform, so a
// visually hidden copy that inherits the logo's or the tagline's caps reads «JAHGENDA», «DUB», «SKA».
// Both projects run Chromium, so the tree a screen reader gets is read over CDP.
test("the screen-reader copies of the H1 and the tagline keep their mixed case", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const named = (role) => nodes.filter((n) => n.role?.value === role).map((n) => n.name?.value);
  expect(named("heading")).toContain("Jahgenda");
  expect(named("link")).toContain("Jahgenda");
  expect(named("StaticText")).toContain("Reggae, Dub, Ska, Schweiz");
  const caps = nodes.map((n) => n.name?.value || "").filter((s) => /^(JAHGENDA|REGGAE, DUB)/.test(s));
  expect(caps).toEqual([]);
});

test("Wann, Wo, Was and Mein Plan announce what is set; a reset never drops the focus to <body>", async ({
  page,
}) => {
  const where = page.locator("#toggle-where");
  const when = page.locator("#toggle-when");
  const what = page.locator("#toggle-what");
  await expect(when).toHaveAccessibleName("Wann");
  await expect(where).toHaveAccessibleName("Wo");
  await expect(what).toHaveAccessibleName("Was");
  for (const c of [when, where, what]) {
    await expect(c).toHaveAttribute("aria-haspopup", "dialog");
    await expect(c).toHaveAttribute("aria-expanded", "false");
    await expect(c.locator(".fl-caret")).toHaveAttribute("aria-hidden", "true"); // ▾ is not spoken
  }
  await expect(page.locator("#search-open")).toHaveAccessibleName("Suche");
  const sheet = await openFilter(page, "where");
  await expect(where).toHaveAttribute("aria-expanded", "true");
  await expect(sheet).toHaveAccessibleName("Wo?");
  await sheet.locator('[data-wo="bern"]').click();
  await expect(where).toHaveAccessibleName("Wo: Bern & Solothurn");
  await expect(where).toBeFocused();
  await expect(results(page)).toHaveText("2 Shows · Bern & Solothurn"); // the hidden status (A10)
  await expect(results(page)).toHaveAttribute("role", "status");
  // «Zurücksetzen» from the keyboard: the focus moves to «Wann» (A10) – never to <body>.
  await resultLine(page).getByRole("button", { name: "Zurücksetzen" }).focus();
  await page.keyboard.press("Enter");
  await expect(when).toBeFocused();
  await expect(where).toHaveAccessibleName("Wo");
  await expect(results(page)).toHaveText("6 Shows, Filter zurückgesetzt");
  // A search alone, reset from the empty state: the focus goes to «Suche».
  await search(page, "xyzzy");
  await expect(page.locator("#status .big")).toHaveText("Nichts gefunden für «xyzzy»");
  await page.locator("#status #reset").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#search-open")).toBeFocused();
  await expect(page.locator("#search-open")).toHaveAccessibleName("Suche");

  // A planned show: the Mein-Plan tab says how many («Mein Plan, 1 Show»), the badge is not read twice.
  await expect(tab(page, "plan")).toHaveAccessibleName("Mein Plan");
  const show = await openShow(page, 0);
  await show.locator('[data-act="plan"]').click();
  await page.keyboard.press("Escape");
  await expect(tab(page, "plan")).toHaveAccessibleName("Mein Plan, 1 Show");
  await expect(tab(page, "plan").locator(".tab-badge")).toHaveAttribute("aria-hidden", "true");
  // Was: its chips are pressed buttons in groups named «Art» and «Stil» (A10).
  const was = await openFilter(page, "what");
  await expect(was.getByRole("group", { name: "Art" }).getByRole("button", { name: "Alle" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await was
    .getByRole("group", { name: "Stil" })
    .getByRole("button", { name: /^Ska\b/ })
    .click();
  await expect(what).toHaveAccessibleName("Was: Ska");
});

test("other-month days in the calendar are not focusable; a tap on one turns the month", async ({ page }) => {
  await tab(page, "calendar").click();
  const others = page.locator("#calendar .cal-cell.other");
  // A month from a Monday to a Sunday (February 2027) has no other-month days: the next one has.
  if ((await others.count()) === 0) await page.locator('#calendar [data-cal="1"]').click();
  await expect(others.first()).toBeVisible();
  // Their day number is no button, only text the screen reader skips. (A show on such a day keeps its
  // pill: that is a link to the show, not the day.)
  await expect(page.locator("#calendar .cal-cell.other button.cal-num")).toHaveCount(0);
  for (const num of await others.locator(".cal-num").all()) {
    await expect(num).toHaveAttribute("aria-hidden", "true");
    expect(await num.evaluate((e) => e.tabIndex)).toBe(-1);
  }
  const title = await page.locator("#calendar .cal-title").textContent();
  await others.first().locator(".cal-num").click(); // on the day, not on a show pill in its cell
  await expect(page.locator("#calendar .cal-title")).not.toHaveText(title);
});

test("choosing a calendar day keeps the focus on it and marks it pressed; the grid stays on screen", async ({
  page,
  isMobile,
}) => {
  await tab(page, "calendar").click();
  const today = page.locator("#calendar .cal-cell.today .cal-num");
  await expect(today).toHaveAttribute("aria-pressed", "true"); // today is the preselected day
  // Another day of this month: three days ahead, or the last one left – on the month's last day, the day
  // before (the grid only has buttons for this month's days).
  const ahead = page.locator("#calendar .cal-cell:not(.other):not(.past):not(.today) .cal-num");
  const left = await ahead.count();
  const next = left
    ? ahead.nth(Math.min(2, left - 1))
    : page.locator("#calendar .cal-cell.past:not(.other) .cal-num").last();
  const day = await next.evaluate((b) => b.closest("[data-day]").dataset.day);
  await next.focus();
  await page.keyboard.press("Enter");
  // The grid is rebuilt on every selection: the focus must land on the new button for the same day.
  const chosen = page.locator(`#calendar [data-day="${day}"] .cal-num`);
  await expect(chosen).toBeFocused();
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#calendar .cal-num[aria-pressed="true"]')).toHaveCount(1);
  if (!isMobile) return;
  // The phone lists the day under the grid: after a tap the grid is still there to pick the next day.
  await page.locator("#calendar .cal-cell.today").tap();
  await page.waitForTimeout(600);
  await expect(page.locator("#calendar .cal-grid")).toBeInViewport({ ratio: 0.5 });
  await expect(page.locator("#calendar .cal-day .show").first()).toBeInViewport();
});

// Elements whose box reaches past the right edge of the viewport. body has overflow-x: clip (a safety
// net), so documentElement.scrollWidth never grows: a scrollWidth check passes while content is cut off.
// Hidden elements (no box) and content inside a container that scrolls sideways on purpose are skipped.
function clippedAtRight(page) {
  return page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const scrolls = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll") return true;
      }
      return false;
    };
    return [...document.querySelectorAll("body *")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => r.width && r.height && r.right > cw + 1 && !scrolls(el))
      .sort((a, b) => b.r.right - a.r.right)
      .slice(0, 3)
      .map(
        ({ el, r }) =>
          `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${String(el.className).split(" ")[0]} right=${Math.round(r.right)}`,
      );
  });
}

test("at 200 % text size nothing overlaps and nothing reaches past the right edge (WCAG 1.4.4)", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 }); // the narrowest common phone
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await page.waitForTimeout(100);
  // Name the culprits in the failure message (a bare «1426 ≠ 1280» from CI took a probe to decode).
  expect(await clippedAtRight(page), "the list cut off at the right edge at 200 %").toEqual([]);
  // The day strip holds the HEUTE pill and the date; the row's text stays clear of its ›.
  const strip = page.locator("#list .day.today .day-strip");
  const [clientW, scrollW] = await strip.evaluate((d) => [d.clientWidth, d.scrollWidth]);
  expect(scrollW).toBeLessThanOrEqual(clientW);
  const row = page.locator("#list .day.today .show").first();
  const chev = await row.locator(".row-chev").boundingBox();
  const title = await row.locator(".row-title").boundingBox();
  expect(title.x + title.width).toBeLessThanOrEqual(chev.x + 1);
  // The day strips at 320 px: «DIESES WOCHENENDE» breaks at its space instead of reaching past the edge
  // (what Linux's wider fonts did at 360 px; a Mac's fonts show it only this narrow).
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 740 });
    const past = await page
      .locator("#list .day-strip > *")
      .evaluateAll((els) =>
        els
          .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .map((e) => e.textContent),
      );
    expect(past, "a day strip reaches past the right edge at 320 px").toEqual([]);
    await page.setViewportSize({ width: 360, height: 740 });
  }

  // The show sheet's buttons at 360 px: every label whole inside its button, nothing past the edge.
  const sheet = await openShow(page, 0);
  await sheet.locator('[data-act="plan"]').click();
  for (const b of await sheet.locator(".show-btn, .show-link").all()) {
    const [cw, sw] = await b.evaluate((e) => [e.clientWidth, e.scrollWidth]);
    expect(sw, await b.textContent()).toBeLessThanOrEqual(cw);
  }
  expect(await clippedAtRight(page), "the show sheet cut off at the right edge at 200 %").toEqual([]);
  await page.keyboard.press("Escape");

  // Mein Plan with a card.
  await tab(page, "plan").click();
  await expect(page.locator(".plan-card")).toHaveCount(1);
  expect(await clippedAtRight(page), "Mein Plan cut off at the right edge at 200 %").toEqual([]);
  const [hc, hs] = await page.locator("#plan-title").evaluate((e) => [e.clientWidth, e.scrollWidth]);
  expect(hs, "the Mein Plan heading is cut short").toBeLessThanOrEqual(hc);
});

// A13: the day strip is an h3 read in full, a day's rows sit in a list, a row is one button named by its
// title, time, venue and town (✓ and › hidden); the Mein-Plan card's buttons name their show.
test("what a screen reader gets: one day heading and its row; a card's buttons name their show", async ({
  page,
}) => {
  await expect(page.locator("#list .day.today")).toMatchAriaSnapshot(`
    - heading /^Heute, [^,]+, \\d+\\. .+/ [level=3]
    - list:
      - listitem:
        - button "Roots Night, 20:30, Dachstock, Bern"
  `);
  const sheet = await openShow(page, 1);
  await sheet.locator('[data-act="plan"]').click();
  await page.keyboard.press("Escape");
  await tab(page, "plan").click();
  const card = page.locator(".plan-card").first();
  await expect(card.locator("a.show-btn.go")).toHaveAccessibleName(
    /^Infos \(öffnet externe Seite\) – Dub Station$/,
  );
  await expect(card.locator('[data-act="cal"]')).toHaveAccessibleName(/In meinen Kalender.* – Dub Station$/);
  await expect(card.locator('[data-act="remove"]')).toHaveAccessibleName("Entfernen – Dub Station");
  await expect(card.getByRole("heading", { level: 3 })).toHaveAccessibleName("Dub Station");
});

// A13: a toast stays at least 5 s – the first plan's «In deinem Plan ✓ …» and the undo after «Entfernen».
test("toasts are still there after 4.5 s", async ({ page }) => {
  const sheet = await openShow(page, 0);
  await sheet.locator('[data-act="plan"]').click();
  const note = sheet.locator(".toast");
  await expect(note).toHaveText(/^In deinem Plan ✓/);
  await page.waitForTimeout(4500);
  await expect(note).toBeVisible();
  await page.keyboard.press("Escape");
  await tab(page, "plan").click();
  await page.locator('.plan-card [data-act="remove"]').click();
  const undo = page.locator("#undo");
  await expect(undo).toContainText("entfernt");
  await page.mouse.move(0, 0); // nowhere near it: the clock runs
  await page.waitForTimeout(4500);
  await expect(undo).toBeVisible();
});

// --- The app shell (PLAN S7) ---------------------------------------------------------------------------

test("the tab bar is a named navigation reached right after the header; the active tab is the page", async ({
  page,
}) => {
  const nav = page.getByRole("navigation", { name: "Ansichten" });
  await expect(nav.getByRole("button", { name: "Liste" })).toHaveAttribute("aria-current", "page");
  // From «ⓘ Info» one Tab lands on the first tab (the bar is drawn at the bottom, but comes early).
  await page.locator("header .info-pill").focus();
  await page.keyboard.press("Tab");
  await expect(tab(page, "list")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "map")).toBeFocused();
});

test("«ⓘ Info» in the header is named «Info», opens the sheet and gets the focus back", async ({ page }) => {
  const button = page.locator("header").getByRole("button", { name: "Info", exact: true });
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  await button.click();
  const info = page.locator("dialog.sheet-info");
  await expect(info).toBeVisible();
  await expect(info).toHaveAccessibleName("Jahgenda");
  await expect(info.locator(".sheet-title")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(info).toBeHidden();
  await expect(button).toBeFocused();
});

// The section title is set in capitals (text-transform); Chromium puts that into the accessibility tree,
// so a screen reader would spell «ÜBER JAHGENDA». The visible copy is hidden from it, a plain copy speaks.
test("the Info sheet's heading is spoken «Über Jahgenda», not in capitals", async ({ page }) => {
  const info = await openInfo(page);
  await expect(info.getByRole("heading", { name: "Über Jahgenda", level: 3 })).toBeVisible();
  await expect(info.locator("section.about")).toHaveAccessibleName("Über Jahgenda");
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const headings = nodes.filter((n) => n.role?.value === "heading").map((n) => n.name?.value);
  expect(headings).toContain("Über Jahgenda");
  const caps = nodes.map((n) => n.name?.value || "").filter((s) => s.includes("ÜBER JAHGENDA"));
  expect(caps).toEqual([]);
});

test("375×667 at 200 % text: the Info, show, Wann, Wo and Was sheets' ✕ stays on screen, the body scrolls inside", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // measured where it rests, not mid-slide
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  const info = await openInfo(page);
  const onScreen = async (loc) => {
    const b = await loc.boundingBox();
    return Boolean(b && b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= 375.5 && b.y + b.height <= 667.5);
  };
  const close = info.locator(".sheet-close");
  expect(await onScreen(close), "✕ on screen").toBe(true);
  const panel = await info.locator(".sheet-panel").boundingBox();
  expect(panel.y).toBeGreaterThanOrEqual(0);
  expect(panel.y + panel.height).toBeLessThanOrEqual(667 + 1);
  const body = info.locator(".sheet-body");
  const [scrollH, clientH] = await body.evaluate((b) => [b.scrollHeight, b.clientHeight]);
  expect(scrollH, "the content scrolls inside the sheet").toBeGreaterThan(clientH);
  await body.evaluate((b) => (b.scrollTop = b.scrollHeight));
  await expect(info.locator(".info-stamp")).toBeInViewport();
  expect(await onScreen(close), "✕ on screen").toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(info).toBeHidden();

  // The show sheet: the same frame (Sheet.svelte), with the most it can carry.
  const sheet = await openShow(page, 0);
  const x = sheet.locator(".sheet-close");
  expect(await onScreen(x), "✕ on screen").toBe(true);
  const p = await sheet.locator(".sheet-panel").boundingBox();
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.y + p.height).toBeLessThanOrEqual(667 + 1);
  const b = sheet.locator(".sheet-body");
  const [sh, ch] = await b.evaluate((e) => [e.scrollHeight, e.clientHeight]);
  expect(sh, "the show sheet scrolls inside").toBeGreaterThan(ch);
  await b.evaluate((e) => (e.scrollTop = e.scrollHeight));
  await expect(sheet.locator('[data-act="share"]')).toBeInViewport();
  await expect(sheet.locator(".show-note")).toBeInViewport();
  expect(await onScreen(x), "✕ on screen").toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // The filter line's sheets (S9): Wann, Wo and Was on the same frame – ✕ on screen, the last choice
  // reachable inside, and Was's gold «6 Shows anzeigen» pinned.
  const last = {
    when: "[data-wann-calendar]",
    where: '[data-wo="tessin"]',
    what: '[data-was="stil"][data-value="ska"]',
  };
  for (const [which, end] of Object.entries(last)) {
    const f = await openFilter(page, which);
    const fx = f.locator(".sheet-close");
    expect(await onScreen(fx), `${which}: ✕ on screen`).toBe(true);
    const fp = await f.locator(".sheet-panel").boundingBox();
    expect(fp.y, which).toBeGreaterThanOrEqual(0);
    expect(fp.y + fp.height, which).toBeLessThanOrEqual(667 + 1);
    await f.locator(".sheet-body").evaluate((e) => (e.scrollTop = e.scrollHeight));
    await expect(f.locator(end)).toBeInViewport();
    expect(await onScreen(fx), `${which}: ✕ on screen`).toBe(true);
    if (which === "what") {
      const button = f.locator(".was-show");
      await expect(button).toHaveText("6 Shows anzeigen");
      expect(await onScreen(button), "the Was button pinned").toBe(true);
      await f.locator(".sheet-body").evaluate((e) => (e.scrollTop = 0));
      expect(await onScreen(button), "the Was button pinned").toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.keyboard.press("Escape");
    await expect(f).toBeHidden();
  }
});

test.describe("axe-core finds no WCAG A/AA violation", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("list, the Wann / Wo / Was sheets, the result line and the empty state", async ({ page }) => {
    await axe(page, "the list");
    await openFilter(page, "when");
    await axe(page, "the Wann sheet");
    await page.keyboard.press("Escape");
    await openFilter(page, "where");
    await axe(page, "the Wo sheet");
    await page.locator('dialog.sheet-where [data-wo="bern"]').click();
    await expect(resultLine(page)).toBeVisible();
    await axe(page, "the filter line with Wo set and the result line");
    await openFilter(page, "what");
    await axe(page, "the Was sheet");
    await page.keyboard.press("Escape");
    await search(page, "xyzzy");
    await expect(page.locator("#status .big")).toBeVisible();
    await axe(page, "the empty state");
    await page.locator("#search-open").click();
    await axe(page, "the open search field");
  });

  test("calendar, map, Mein Plan (empty and with a show)", async ({ page }) => {
    await tab(page, "calendar").click();
    await expect(page.locator("#calendar .cal-grid")).toBeVisible();
    await axe(page, "the calendar");
    await tab(page, "map").click();
    await expect(page.locator("#map-view")).toBeVisible();
    await axe(page, "the map");
    await tab(page, "plan").click();
    await expect(page.locator(".plan-empty .big")).toHaveText("Noch nichts geplant.");
    await axe(page, "Mein Plan, empty");
    await tab(page, "list").click();
    const sheet = await openShow(page, 0);
    await sheet.locator('[data-act="plan"]').click();
    await page.keyboard.press("Escape");
    await tab(page, "plan").click();
    await expect(page.locator(".plan-card")).toHaveCount(1);
    await axe(page, "Mein Plan");
  });

  test("the show sheet, with its toast, and the list with a planned row", async ({ page }) => {
    let sheet = await openShow(page, 0);
    await axe(page, "the show sheet");
    await sheet.locator('[data-act="plan"]').click();
    await expect(sheet.locator(".toast")).toBeVisible();
    await axe(page, "the show sheet with the first-plan toast");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await axe(page, "the list with a planned row");
  });

  test("the Info sheet", async ({ page }) => {
    await openInfo(page);
    await axe(page, "the Info sheet");
  });

  test("the install sheet", async ({ page }) => {
    // A desktop shows the «App» pill once the browser offers install (a stand-in event); the iPhone always.
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      e.prompt = () => Promise.resolve();
      e.userChoice = Promise.resolve({ outcome: "dismissed", platform: "web" });
      window.dispatchEvent(e);
    });
    await page.locator(".app-pill").click();
    await expect(page.locator("dialog.sheet-install")).toBeVisible();
    await expect(page.locator("dialog.sheet-install")).toHaveAccessibleName(/^Jahgenda als App/);
    await axe(page, "the install sheet");
    // ✕ closes it and hands the focus back to the pill.
    await page.locator("dialog.sheet-install .sheet-close").click();
    await expect(page.locator("dialog.sheet-install")).toBeHidden();
    await expect(page.locator(".app-pill")).toBeFocused();
  });
});
