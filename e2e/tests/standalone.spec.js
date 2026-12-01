// The installed app (PLAN S11, A6, A18): the home-screen icon opens the page standalone – navigator.standalone
// and display-mode: standalone – and the page draws under the status bar and the home indicator
// (viewport-fit=cover). On the Chromium phones the insets of an iPhone 13 come over CDP (47 px top, 34 px
// bottom); WebKit has no CDP and a desktop window no notch, so there the same checks run with the insets at 0. Checks: no «App» pill, the tab bar sits above
// the home indicator, every sheet's content and buttons clear it, nothing reaches past the right edge on any
// tab. The real device (Seraina's iPhone) follows the release (PLAN §0.6).
const {
  test,
  expect,
  useFixture,
  openList,
  tab,
  openShow,
  openInfo,
  openFilter,
  filterClosed,
  clippedAtRight,
  asInstalledApp,
} = require("./helpers");

// The insets the page is given: an iPhone 13's on the Chromium phones, none in WebKit and on the desktop.
const insetOf = ({ browserName, isMobile }) =>
  browserName === "chromium" && isMobile ? { top: 47, bottom: 34 } : { top: 0, bottom: 0 };

test.beforeEach(async ({ page, browserName, isMobile }) => {
  const inset = insetOf({ browserName, isMobile });
  if (inset.top) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { ...inset, left: 0, right: 0 } });
  }
  await useFixture(page);
  await asInstalledApp(page);
  await openList(page);
});

// The bottom of what a sheet shows at the end of its content: its button row, else its last line – scrolled
// to the end first. It must stay above the home indicator.
async function sheetBottom(sheet) {
  return sheet.evaluate((d) => {
    const body = d.querySelector(".sheet-body");
    body.scrollTop = body.scrollHeight;
    const actions = d.querySelector(".sheet-actions");
    const last = actions
      ? [...actions.children].at(-1)
      : [...body.querySelectorAll("*")].filter((e) => e.getClientRects().length).at(-1);
    return last.getBoundingClientRect().bottom;
  });
}

test("no «App» pill; the tab bar's buttons sit above the home indicator, its background runs to the edge", async ({
  page,
  browserName,
  isMobile,
}) => {
  const inset = insetOf({ browserName, isMobile });
  await expect(page.locator(".app-pill")).toHaveCount(0);
  await expect(page.locator("header .info-pill")).toBeVisible();
  const vh = await page.evaluate(() => innerHeight);
  const bar = await page.locator("#tabbar").boundingBox();
  expect(Math.round(bar.y + bar.height)).toBe(vh);
  for (const name of ["list", "map", "calendar", "plan"]) {
    const b = await tab(page, name).boundingBox();
    expect(b.y + b.height, name).toBeLessThanOrEqual(vh - inset.bottom + 0.5);
    expect(b.height, name).toBeGreaterThanOrEqual(44 - 0.05);
  }
  // The toasts dock above the bar too (the undo toast after «Entfernen» is one): their offset counts the inset.
  const dock = await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.height = "var(--dock)";
    document.body.append(d);
    const h = d.getBoundingClientRect().height;
    d.remove();
    return h;
  });
  expect(Math.abs(dock - bar.height)).toBeLessThanOrEqual(1.5); // the bar adds its 1 px top border
  // Under the status bar: the sticky filter line, once the header has scrolled away, starts below it.
  await page.evaluate(() => window.scrollTo(0, 400));
  const line = await page.locator("#filters .fl-controls").boundingBox();
  expect(line.y).toBeGreaterThanOrEqual(inset.top - 0.5);
});

test("every sheet clears the home indicator and the status bar: show, Info, Wann, Wo, Was", async ({
  page,
  browserName,
  isMobile,
}) => {
  const inset = insetOf({ browserName, isMobile });
  await page.emulateMedia({ reducedMotion: "reduce" }); // measured where they rest
  const vh = await page.evaluate(() => innerHeight);
  const check = async (sheet, what) => {
    expect(await sheetBottom(sheet), `${what}: its end above the home indicator`).toBeLessThanOrEqual(
      vh - inset.bottom + 0.5,
    );
    const close = await sheet.locator(".sheet-close").boundingBox();
    expect(close.y, `${what}: ✕ below the status bar`).toBeGreaterThanOrEqual(inset.top - 0.5);
  };
  await check(await openShow(page, 0), "the show sheet");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet-show")).toBeHidden();
  await check(await openInfo(page), "the Info sheet");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet-info")).toBeHidden();
  for (const which of ["when", "where", "what"]) {
    await check(await openFilter(page, which), `the ${which} sheet`);
    await page.keyboard.press("Escape");
    await filterClosed(page, which);
  }
});

test("nothing reaches past the right edge, on any tab", async ({ page }) => {
  for (const name of ["list", "calendar", "plan", "map"]) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
    expect(await clippedAtRight(page), name).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.clientWidth),
    );
  }
});
