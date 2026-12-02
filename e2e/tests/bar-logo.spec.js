// The logo moves over (owner, 2026-12-01: «when scrolled down, show the jahgenda logo on the right, so it
// moves over»): while the header's lockup is on screen the filter line has no logo; once it is gone,
// Jahgenda sits at the line's right end – the mark and the wordmark, the mark alone or nothing, by the room
// the chips leave right of the last one (FilterBar.svelte room()) –, never over a chip and never moving
// one. It is gone again at the top, while the search is open and on Karte; a tap goes back to the top with
// the focus on the header's logo link; hidden it is no tab stop and nothing for a screen reader; axe stays
// clean. At 100 % text a phone's default line is full («Konzert · Festival» fills 390 px in German), so the
// tests that need the logo on screen take Was = «Alle» and at least 430 px (the iPhone SE project at 200 %
// text: its own width, where Was sits on a row of its own).
const {
  test,
  expect,
  useFixture,
  openList,
  plusDays,
  show,
  fixtureShows,
  openShow,
  tab,
  axe,
  pressTab,
  asInstalledApp,
} = require("./helpers");

// Ten more concerts, so every project's list scrolls well past the header on any E2E_TODAY.
const VENUES = ["Dachstock", "Kaufleuten", "Schüür", "KIFF", "Rote Fabrik"];
const MORE = Array.from({ length: 10 }, (_, i) =>
  show(plusDays(i + 1), `Riddim Session ${i + 1}`, VENUES[i % VENUES.length], ["reggae"]),
);
const NAMES = { de: "Jahgenda – nach oben", fr: "Jahgenda – haut de page", en: "Jahgenda – back to the top" };
const logo = (page) => page.locator("#filters .bar-logo");

// The line as it is drawn: the chips' boxes relative to the line (so a scroll does not count), the logo's
// box and its face (the mark and the word), its mode and whether it is shown.
const line = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const c = document.querySelector("#filters .fl-controls");
            const l = c.querySelector(".bar-logo");
            const cr = c.getBoundingClientRect();
            const rel = (e) => {
              const r = e.getBoundingClientRect();
              return {
                left: r.left - cr.left,
                right: r.right - cr.left,
                top: r.top - cr.top,
                bottom: r.bottom - cr.top,
              };
            };
            const chips = [...c.children].filter((e) => e !== l && e.getClientRects().length > 0);
            resolve({
              chips: chips.map(rel),
              logo: rel(l),
              face: rel(l.querySelector(".bar-logo-face")),
              width: cr.width,
              mode: l.classList.contains("full") ? "full" : l.classList.contains("none") ? "none" : "mark",
              on: l.classList.contains("on"),
              visible: getComputedStyle(l).visibility === "visible",
              inert: l.inert,
              scrollWidth: document.documentElement.scrollWidth,
              clientWidth: document.documentElement.clientWidth,
            });
          }),
        ),
      ),
  );

// Past the header: its bottom 20 px above the window (the bar is stuck by then).
async function scrollPastHeader(page) {
  await page.evaluate(() => {
    const head = document.getElementById("top").getBoundingClientRect();
    window.scrollTo(0, window.scrollY + head.bottom + 20);
  });
  await expect(page.locator("#filters")).toHaveClass(/\bstuck\b/);
}
async function scrollToTop(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator("#filters")).not.toHaveClass(/\bstuck\b/);
  await expect(logo(page)).toBeHidden();
}
// The line once it is still: two snapshots alike in a row. fit() (the «Suche» chip's width) answers a load
// or a tab in a frame of its own, after its ResizeObserver, so a snapshot just after one can come a frame
// early.
async function steady(page) {
  const same = (a, b) =>
    JSON.stringify(a.chips) === JSON.stringify(b.chips) && a.mode === b.mode && a.visible === b.visible;
  let prev = await line(page);
  for (let i = 0; i < 20; i++) {
    const next = await line(page);
    if (same(prev, next)) return next;
    prev = next;
  }
  throw new Error("the filter line never stood still");
}
// The line once the observers have spoken: shown exactly when there is room (an observer reports in a task
// of its own, a frame or two after the scroll).
async function settled(page, what = "") {
  await expect
    .poll(async () => {
      const s = await line(page);
      return s.visible === (s.mode !== "none");
    }, `${what}: shown exactly when it has room`)
    .toBe(true);
  return steady(page);
}
// Tap (or click) the line where it is. Playwright's own click first scrolls the element «into view» – for
// an element of the stuck bar that scrolls the page back to the bar's place in the flow, under the header.
async function pressAt(page, locator, hasTouch) {
  const b = await locator.boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

// The rule the line keeps wherever the logo is shown: at the right end, on a chip row, clear of every chip
// that shares its rows, nothing past the screen; the chips where they were without it.
function expectInLine(state, before, what) {
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  expect(state.chips.length, what).toBe(before.chips.length);
  state.chips.forEach((b, i) => {
    const a = before.chips[i];
    expect(
      near(a.left, b.left) && near(a.right, b.right) && near(a.top, b.top),
      `${what}: chip ${i} moved from ${JSON.stringify(a)} to ${JSON.stringify(b)}`,
    ).toBe(true);
  });
  expect(state.scrollWidth, `${what}: nothing past the screen`).toBeLessThanOrEqual(state.clientWidth);
  if (!state.visible) return;
  expect(near(state.logo.right, state.width), `${what}: at the line's right end`).toBe(true);
  for (const b of state.chips) {
    const sharesRow = b.top < state.logo.bottom && b.bottom > state.logo.top;
    if (sharesRow) expect(state.face.left - b.right, `${what}: clear of the chip`).toBeGreaterThanOrEqual(6);
  }
  expect(
    state.chips.some(
      (b) => Math.abs(b.top - state.logo.top) <= 1 && Math.abs(b.bottom - state.logo.bottom) <= 1,
    ),
    `${what}: on a chip row`,
  ).toBe(true);
}

// A line with room for the logo: Was = «Alle» (one word, no set chip to fill the line), 430 px or wider at
// 100 % text; the 200 % project keeps its width (Was on a row of its own).
async function lineWithRoom(page, textScale, lang = "de") {
  const vp = page.viewportSize();
  if (textScale === 1 && vp.width < 430) await page.setViewportSize({ width: 430, height: vp.height });
  await page.goto(`/?lang=${lang}#art=all`);
  await expect(page.locator("#list .show").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // boxes at rest (the slide is its own test)
  await useFixture(page, { extra: MORE });
});

test("hidden while the header's lockup is on screen; at the line's right end once it is gone; gone again at the top", async ({
  page,
  textScale,
}) => {
  await lineWithRoom(page, textScale);
  const top = await steady(page);
  expect(top.visible).toBe(false);
  expect(top.inert).toBe(true);
  await expect(logo(page)).toBeHidden();
  await expect(page.getByRole("button", { name: NAMES.de })).toHaveCount(0);
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  const down = await steady(page);
  expect(down.mode).not.toBe("none");
  expect(down.inert).toBe(false);
  expectInLine(down, top, "scrolled");
  await expect(page.getByRole("button", { name: NAMES.de })).toBeVisible();
  await expect(logo(page)).toHaveAttribute("title", NAMES.de);
  // Desktop: the mark and JAHGENDA, «Jah» cream and «genda» gold as in the header.
  if (page.viewportSize().width >= 1000 && textScale === 1) {
    expect(down.mode).toBe("full");
    await expect(logo(page).locator(".bar-logo-word")).toHaveText("Jahgenda");
    const [jah, genda] = await logo(page)
      .locator(".bar-logo-word > span")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
    const header = await page
      .locator("#top .logo-word")
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
    expect([jah, genda]).toEqual(header);
  } else expect(down.mode).toBe("mark");
  await axe(page, "the line with the logo");
  await scrollToTop(page);
  await expect(logo(page)).toBeHidden();
  expect((await line(page)).inert).toBe(true);
  await axe(page, "the line without the logo");
});

// The room rule over the widths and languages a visitor brings (320 to 430 px phones, a desktop), with the
// default Was «Konzert · Festival» and a set search term: whatever shows, the chips never move for it.
test("the chips come first: mark and wordmark, the mark alone or nothing – never a chip moved, never over one", async ({
  page,
  textScale,
}) => {
  test.setTimeout(180_000);
  const height = page.viewportSize().height;
  const seen = [];
  for (const [lang, hash] of [
    ["de", "art=concert,festival"],
    ["fr", "art=concert,festival"],
    ["en", "art=concert,festival"],
    ["de", "q=riddim&art=concert,festival"], // a set search: «riddim» and ✕ in the line
    ["de", "art=all"],
  ]) {
    for (const width of [320, 360, 375, 390, 430, 1280]) {
      const what = `${lang} #${hash} at ${width} px`;
      // A fresh load at each width, as a phone has one: after an in-place resize Playwright's WebKit on
      // Linux (CI) delivers no ResizeObserver until something repaints – fit() would still answer for the
      // old width (the search pill 129.6 px at 320, then 71 px after the scroll), with or without the logo.
      await page.setViewportSize({ width, height });
      await page.goto("about:blank");
      await page.goto(`/?lang=${lang}#${hash}`);
      await expect(page.locator("#list .show").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await scrollToTop(page); // hidden at the top
      const top = await steady(page);
      await scrollPastHeader(page);
      const down = await settled(page, what);
      expectInLine(down, top, what);
      await expect(logo(page)).toHaveAttribute("aria-label", NAMES[lang]);
      seen.push(`${what}: ${down.mode}`);
      // Where the answer has a wide margin on any platform's fonts (CI's Linux ones are wider): a full
      // German default line on a phone (the set Was fills it), the mark and the word on a desktop with
      // Was = «Alle», the mark alone on a 430 px phone with it.
      if (textScale !== 1 || lang !== "de") continue;
      if (hash === "art=concert,festival" && width <= 390) expect(down.mode, what).toBe("none");
      if (hash === "art=all" && width === 1280) expect(down.mode, what).toBe("full");
      if (hash === "art=all" && width === 430) expect(down.mode, what).toBe("mark");
    }
  }
  test.info().annotations.push({ type: "modes", description: seen.join(" · ") });
});

test("a tap goes back to the top: the focus on the header's logo link, the logo gone, the filters kept", async ({
  page,
  textScale,
  hasTouch,
}) => {
  await lineWithRoom(page, textScale);
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  await pressAt(page, logo(page), hasTouch);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("#top .logo-link")).toBeFocused();
  await expect(logo(page)).toBeHidden();
  await expect(page).toHaveURL(/#art=all$/);
  // The keyboard: after Was the next stop is the logo while it shows, and never while it is hidden.
  await page.locator("#toggle-what").focus();
  await pressTab(page);
  await expect(logo(page)).not.toBeFocused();
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  await page.locator("#toggle-what").evaluate((e) => e.focus({ preventScroll: true }));
  await pressTab(page);
  // The browser may scroll the page back to the bar's place under the header for the focus (a stuck bar's
  // control, Chromium and WebKit): a focused logo stays until the focus leaves it.
  await expect(logo(page)).toBeFocused();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(logo(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("#top .logo-link")).toBeFocused();
});

test("with motion it slides in from the right and fades; under reduced motion it just appears", async ({
  page,
  textScale,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await lineWithRoom(page, textScale);
  const face = logo(page).locator(".bar-logo-face");
  const motion = () =>
    face.evaluate((f) => {
      const b = f.parentElement;
      return {
        slide: getComputedStyle(f).transform,
        slideFor: getComputedStyle(f).transitionDuration,
        fadeFor: getComputedStyle(b).transitionDuration,
      };
    });
  const hidden = await motion();
  expect(hidden.slide).toMatch(/^matrix\(1, 0, 0, 1, 12, 0\)$/); // 12 px to the right, inside the gutter
  expect(hidden.slideFor).toBe("0.2s");
  expect(hidden.fadeFor.split(", ")[0]).toBe("0.2s");
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  await expect.poll(async () => (await motion()).slide).toBe("none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect((await motion()).slideFor).toBe("0s");
});

test("hidden while the search is open, back when it closes", async ({ page, textScale, hasTouch }) => {
  await lineWithRoom(page, textScale);
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  await pressAt(page, page.locator("#search-open"), hasTouch);
  await expect(page.locator("#q")).toBeFocused();
  await expect(logo(page)).toBeHidden();
  await expect(page.getByRole("button", { name: NAMES.de })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#q")).toBeHidden();
  await expect(logo(page)).toBeVisible();
});

test("Kalender has it once the header is gone; Karte (no header) and Mein Plan (no line) never", async ({
  page,
  textScale,
}) => {
  await lineWithRoom(page, textScale);
  await tab(page, "calendar").click();
  await expect(page.locator(".calendar")).toBeVisible();
  await expect(logo(page)).toBeHidden();
  const top = await steady(page);
  await scrollPastHeader(page);
  // No Wann there: at 200 % text the three controls fill the 375 px line, and the logo stays out.
  if (textScale === 1) await expect(logo(page)).toBeVisible();
  expectInLine(await settled(page, "Kalender"), top, "Kalender");
  await tab(page, "map").click();
  await expect(page.locator("#map-view")).toBeVisible();
  await expect(page.locator("#top")).toBeHidden();
  await expect(page.locator("#filters")).toBeVisible();
  await expect(logo(page)).toBeHidden();
  await tab(page, "plan").click();
  await expect(page.locator("#filters")).toBeHidden();
  await expect(logo(page)).toBeHidden();
  await tab(page, "list").click();
  await expect(logo(page)).toBeHidden();
  const listTop = await steady(page);
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  expectInLine(await settled(page, "Liste"), listTop, "Liste");
});

// Karte hides the header: «hidden» and «scrolled past» both read «not intersecting», and an observer reports
// changes only – the way back to a list that is still scrolled down («‹ Zurück zur Show») must bring it back.
test("back from Karte to a list scrolled down («‹ Zurück zur Show»): the logo is there again", async ({
  page,
  textScale,
}) => {
  await lineWithRoom(page, textScale);
  const last = fixtureShows().find((s) => s.title === "Next Month Ska"); // the list's last row on any day
  const row = page.locator(`#list .show[data-id="${last.id}"] .row`);
  await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await expect(logo(page)).toBeVisible();
  const sheet = await openShow(page, last.id);
  await sheet.locator('[data-act="map"]').click();
  await expect(tab(page, "map")).toHaveAttribute("aria-current", "page");
  await expect(logo(page)).toBeHidden();
  await page.getByRole("button", { name: "Zurück zur Show" }).click();
  await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
  await expect(sheet).toBeVisible();
  await sheet.locator(".sheet-close").click();
  await expect(sheet).toBeHidden();
  expect(
    await page.evaluate(() => document.getElementById("top").getBoundingClientRect().bottom),
  ).toBeLessThan(0);
  await expect(logo(page)).toBeVisible();
});

// The installed app draws under the status bar: a lockup behind it is off screen. The Chromium phones get an
// iPhone 13's insets over CDP (47 px top); WebKit has no CDP, so there the inset is 0 and the same scroll
// leaves the lockup on screen.
test("installed app: the lockup under the status bar counts as gone; the logo sits below the status bar", async ({
  page,
  browserName,
  isMobile,
  textScale,
}) => {
  const top = browserName === "chromium" && isMobile ? 47 : 0;
  if (top) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, bottom: 34, left: 0, right: 0 } });
  }
  await asInstalledApp(page);
  await lineWithRoom(page, textScale);
  // The lockup's foot 20 px from the top of the window: behind a 47 px status bar, on screen without one.
  await page.evaluate(() => {
    const lockup = document.querySelector("#top .logo").getBoundingClientRect();
    window.scrollTo(0, window.scrollY + lockup.bottom - 20);
  });
  if (top) await expect(logo(page)).toBeVisible();
  else {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await expect(logo(page)).toBeHidden();
  }
  await scrollPastHeader(page);
  await expect(logo(page)).toBeVisible();
  const box = await logo(page).boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(top - 0.5);
});
