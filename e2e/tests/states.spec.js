// Loading, error and deep-link states: a filter tap never replaces the skeleton or the error with a
// false «Noch nichts im Kalender», the error offers a retry, the empty state comes into view when
// filtering while scrolled, a show link opens its sheet (and ✕ leaves its row under the bar, not behind it),
// stale show links say so and old list links (#m=…, sharing is cut) go silent.
const {
  test,
  expect,
  FIXTURE,
  useFixture,
  openList,
  watchErrors,
  tab,
  showSheet,
  search,
  DEFAULT_HASH,
} = require("./helpers");
const { shortId } = require("../../src/lib/hash.js");

test("typing while the data loads keeps the skeleton; a 500 shows an error with a retry", async ({
  page,
}) => {
  await useFixture(page);
  let release;
  const gate = new Promise((r) => (release = r));
  await page.route("**/data/shows.json", async (route) => {
    await gate;
    await route.fulfill({ status: 500, body: "nope" });
  });
  await page.goto("/");
  const skeleton = page.locator("#status .skeleton"); // the six skeleton day groups live in #status
  await expect(skeleton).toBeVisible();
  await page.locator("#search-open").click();
  await page.locator("#q").fill("dub");
  await page.waitForTimeout(200);
  await expect(skeleton).toBeVisible();
  // Nothing but the sr loading line: no false «Noch nichts im Kalender» (the skeleton itself has no text).
  await expect(page.locator("#status")).toHaveText("Lade Shows …");

  release();
  await expect(page.locator("#status .big")).toHaveText("Daten konnten nicht geladen werden"); // online, so not «Kein Empfang»
  await page.locator("#q").fill("ska");
  await page.keyboard.press("Enter"); // the keyboard goes down: the tab bar is back (it steps aside for it)
  await tab(page, "calendar").click();
  await expect(page.locator("#status .big")).toHaveText("Daten konnten nicht geladen werden"); // the error stays

  await page.unroute("**/data/shows.json");
  await useFixture(page); // the real route again
  await page.click("#status #retry");
  await expect(page.locator("#status")).toHaveText("");
  await expect(page.locator("#calendar .cal-grid")).toBeVisible(); // the view chosen meanwhile
  await tab(page, "list").click();
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // the first visit's Art
});

test("a search with no result while scrolled brings «Nichts gefunden» into view", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  // Make the page long enough to scroll on the desktop too.
  await page.evaluate(() => (document.getElementById("foot").style.minHeight = "3000px"));
  await page.evaluate(() => window.scrollTo(0, 1200));
  await search(page, "zzzz");
  await expect(page.locator("#status .big")).toHaveText("Nichts gefunden für «zzzz» · Konzert · Festival"); // the cause
  await page.waitForTimeout(300); // the bar grows a row when it sticks; the page corrects once more
  const box = await page.locator("#status").boundingBox();
  const bar = await page.locator("#filters").boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  expect(box.y).toBeLessThan(bar.y + bar.height + 200);
});

test("a show link opens its sheet, also when venues.web.json comes late; ✕ leaves its row under the bar", async ({
  page,
}) => {
  await useFixture(page);
  // venues.web.json arrives late, after the sheet opened – the rows grow by then.
  await page.route("**/data/venues.web.json", async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await openList(page);
  const id = await page.locator("#list .show").last().getAttribute("data-id");
  // textContent: a month off screen is not rendered (content-visibility), and WebKit's innerText is "" there.
  const title = (await page.locator("#list .show").last().locator(".row-title").textContent()).trim();
  await page.goto(`/#${shortId(id)}`);
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName(title.replace(/\s*✓$/, ""));
  await page.waitForTimeout(1200); // venues re-render
  await expect(sheet).toBeVisible(); // the sheet survived the re-render
  await expect(page).toHaveURL(/\/#art=concert,festival$/); // the address is the filter state again (the defaults)
  await sheet.locator(".sheet-close").click();
  await expect(sheet).toBeHidden();
  // The focus lands on the show's row: in view, not behind the sticky bar.
  const row = page.locator(`#list .show[data-id="${id}"] button.row`);
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
  const box = await row.boundingBox();
  const bar = await page.locator("#filters").boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  expect(box.y + box.height).toBeLessThanOrEqual((await page.locator("#tabbar").boundingBox()).y + 1);
});

test("a link to a show that is gone says so instead of silently showing everything", async ({ page }) => {
  await useFixture(page);
  await page.goto("/#zzzzzzz");
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // the plain list: the defaults
  await expect(page.locator(".link-note")).toContainText("nicht mehr in der Agenda");
  await expect(page).toHaveURL(new RegExp(`/${DEFAULT_HASH}$`));
});

// Sharing is cut (2026-11-30): a list link from before opens the plain view – no list mode, no «Geteilte
// Liste», no note, no console error – and its m= / mine= part leaves the address bar (the defaults' art=
// takes its place). Each is a fresh load.
test("old list links go silent: #m=<known>, #m=<unknown>, #mine=<id>:g and #m=…&view=map", async ({
  page,
  baseURL,
}) => {
  await useFixture(page);
  const errors = watchErrors(page, baseURL);
  await openList(page);
  const id = await page.locator("#list .show").first().getAttribute("data-id");
  for (const [hash, view] of [
    [`#m=${shortId(id)}g`, "list"], // a known show
    ["#m=zzzzzzzi,yyyyyyyg,von:Kusi", "list"], // shows that are gone
    [`#mine=${encodeURIComponent(id)}:g`, "list"], // the oldest form
    [`#m=${shortId(id)}i&view=map`, "map"],
  ]) {
    await page.goto("about:blank");
    await page.goto(`/${hash}`);
    if (view === "map") {
      await expect(page.locator("#map-view")).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/${DEFAULT_HASH}&view=map$`));
    } else {
      await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault);
      await expect(page).toHaveURL(new RegExp(`/${DEFAULT_HASH}$`));
    }
    await expect(page.locator(".link-note"), hash).toBeHidden();
    await expect(showSheet(page), hash).toBeHidden(); // a list link opens no show
  }
  expect(errors).toEqual([]);
});

// The page brings it into the band between the sticky filter line and the tab bar by itself – at 200 % text
// too (the iPhone SE project), where the card's heading then goes under the line.
test("the error's «Nochmals versuchen» is on screen without scrolling – also at 320×568 and in landscape", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone only");
  await useFixture(page);
  await page.route("**/data/shows.json", (route) => route.fulfill({ status: 500, body: "nope" }));
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const retry = page.locator("#status #retry");
    await expect(retry).toBeVisible();
    await page.waitForTimeout(400); // the page scrolls the button into the fold
    const box = await retry.boundingBox();
    const bar = await page.locator("#tabbar").boundingBox();
    const line = await page.locator("#filters").boundingBox();
    expect(box.y + box.height, `${width}×${height}: above the tab bar`).toBeLessThanOrEqual(bar.y + 0.5);
    expect(box.y, `${width}×${height}: below the filter line`).toBeGreaterThanOrEqual(
      line.y + line.height - 0.5,
    );
  }
});
