// The show sheet (PLAN §3.1 F, story S8): a tap on a row or Enter on it opens one sheet with every action –
// Tickets, «＋ In meinen Plan», «In meinen Kalender», «Infos beim Veranstalter», the one «Teilen» – and the
// footnote. ✕, Escape, the scrim and Back close it and give the focus back to the row – on every tab, also
// in WebKit, which focuses no button on a tap (every spec runs on the WebKit iPhones too); a scrim tap
// never reaches the row under it. A #<short> link opens it; a stale one says so. «Teilen» is the share
// sheet, else the link copied («Link kopiert» only when that worked, else the link shown to copy by hand).
const {
  test,
  expect,
  NOW,
  TODAY,
  iso,
  plusDays,
  show,
  useFixture,
  openList,
  showSheet,
  openShow,
  seedPlan,
  tab,
  watchErrors,
  textAt100,
  FIXTURE,
} = require("./helpers");
const { shortId } = require("../../src/lib/hash.js");

// The Back entry on top: "sheet:…" while a sheet is open, "" once it is gone.
const entry = (page) => page.evaluate(() => (history.state && history.state.overlay) || "");
// The focus ring as drawn: [box-shadow, outline style].
const ring = (loc) =>
  loc.evaluate((e) => {
    const s = getComputedStyle(e);
    return [s.boxShadow, s.outlineStyle];
  });
const ROOTS = "Roots Night";

const WITH_TICKETS = {
  ...show(plusDays(5), "15 Years Dubtopia", "Dachstock", ["dub", "reggae"], "22:30"),
  tickets: "https://example.org/tickets/dubtopia",
  url: "https://example.org/dachstock/dubtopia",
};
const TICKETS_IS_URL = {
  ...show(plusDays(6), "Ska Weekender", "Schüür", ["ska"]),
  tickets: "https://example.org/event",
};

test("a tap and Enter open it, named by the title, which has the first focus; ✕, Escape and Back close it and the focus goes back to the row", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  const row = page.locator("#list .show").first().locator("button.row");
  await expect(row).toHaveAttribute("aria-label", /^Roots Night/);

  // A tap.
  const sheet = await openShow(page, 0);
  await expect(sheet).toHaveAccessibleName(ROOTS);
  await expect(sheet.locator(".sheet-title")).toBeFocused();
  // The title is no control: it wears no ring. In WebKit the focus it gets from script after a tap counts
  // as :focus-visible, and the global ring is a box-shadow (base.css), not an outline.
  expect(await ring(sheet.locator(".sheet-title")), "no ring on the title after a tap").toEqual([
    "none",
    "none",
  ]);
  await sheet.locator(".sheet-close").click();
  await expect(sheet).toBeHidden();
  await expect(row).toBeFocused();
  await expect.poll(() => entry(page)).toBe("");

  // Enter on the focused row: one sheet, one Back entry (never fired twice).
  await page.evaluate(() => {
    window.__pushes = 0;
    const push = history.pushState.bind(history);
    history.pushState = (...a) => {
      window.__pushes++;
      return push(...a);
    };
  });
  await page.keyboard.press("Enter");
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".sheet-title")).toBeFocused();
  expect(await ring(sheet.locator(".sheet-title")), "no ring on the title after Enter").toEqual([
    "none",
    "none",
  ]);
  await expect.poll(() => entry(page)).toMatch(/^sheet:/);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__pushes)).toBe(1);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(row).toBeFocused();

  // Back (Android's Back button) closes only the sheet; the next Back leaves.
  await page.keyboard.press("Enter");
  await expect.poll(() => entry(page)).toMatch(/^sheet:/);
  const url = page.url();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(row).toBeFocused();
  expect(page.url()).toBe(url);
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault);
});

// WebKit focuses no button on a tap: it focuses the nearest focusable container, #views (tabindex=-1, the
// skip link's target). The focus must still go back to what was tapped, and #views never wears the ring.
test("on every tab the focus goes back to what was tapped – a row under the calendar, a Mein-Plan card's title – and #views never wears the ring", async ({
  page,
}) => {
  const roots = `${iso(TODAY)}-roots-night-bern`;
  await useFixture(page);
  await seedPlan(page, { [roots]: "interested" });
  await openList(page);
  const sheet = showSheet(page);
  const close = async () => {
    await expect(sheet).toBeVisible();
    await expect.poll(() => entry(page)).toMatch(/^sheet:/);
    await sheet.locator(".sheet-close").click();
    await expect(sheet).toBeHidden();
  };

  // The calendar: today's show in the rows under the grid – by a tap, and by a #<short> link.
  await tab(page, "calendar").click();
  const day = page.locator(`#calendar .cal-day .show[data-id="${roots}"] button.row`);
  await day.click();
  await close();
  await expect(day).toBeFocused();
  await page.evaluate((h) => (location.hash = h), shortId(roots));
  await close();
  await expect(day).toBeFocused();

  // Mein Plan: the card's title.
  await tab(page, "plan").click();
  const title = page.locator(`.plan-card[data-id="${roots}"] .card-open`);
  await title.click();
  await close();
  await expect(title).toBeFocused();

  // #views focused all the same (the skip link, or WebKit on a tap): neither the outline nor the box-shadow
  // ring of :focus-visible around the whole tab.
  const views = await page.locator("#views").evaluate((v) => {
    v.focus();
    const cs = getComputedStyle(v);
    return { shadow: cs.boxShadow, outline: cs.outlineStyle };
  });
  expect(views).toEqual({ shadow: "none", outline: "none" });
});

test("a tap on the scrim closes it and never activates the row under it", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // measured where the panel rests
  // A tall phone: the bottom sheet leaves the first row under the scrim above it.
  if (isMobile) await page.setViewportSize({ width: 390, height: 900 });
  await useFixture(page);
  await openList(page);
  // At the default text size: at 200 % (the iPhone SE project) the sheet covers all but a strip above it.
  await textAt100(page);
  await page
    .locator("#list .show")
    .first()
    .evaluate((e) => e.scrollIntoView({ block: "start" }));
  const sheet = await openShow(page, 1);
  const panel = await sheet.locator(".sheet-panel").boundingBox();
  const spot = await page.locator("#list .show button.row").evaluateAll((rows, p) => {
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      const x = b.left + 12;
      const y = b.top + b.height / 2;
      const outside = y < p.y || y > p.y + p.height || x < p.x || x > p.x + p.width;
      if (outside && y > 0 && y < innerHeight) return { x, y, id: r.closest(".show").dataset.id };
    }
    return null;
  }, panel);
  expect(spot, "a row lies under the scrim").not.toBeNull();
  await page.evaluate(() => {
    window.__rows = 0;
    document.addEventListener(
      "click",
      (e) => e.target.closest && e.target.closest(".row") && window.__rows++,
      true,
    );
  });
  if (isMobile) await page.touchscreen.tap(spot.x, spot.y);
  else await page.mouse.click(spot.x, spot.y);
  await expect(sheet).toBeHidden();
  await page.waitForTimeout(500);
  await expect(sheet).toBeHidden(); // the row under the scrim did not open its sheet
  expect(await page.evaluate(() => window.__rows)).toBe(0);
  await expect.poll(() => entry(page)).toBe("");
});

test("a #<short> link opens the sheet and leaves the address bar; ✕ lands on the row; a stale link says so", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  // By its id, not its place: on a month's last days the next month's fixture shows come before it.
  const id = `${iso(plusDays(10))}-ska-fiesta-luzern`;
  await expect(page.locator(`#list .show[data-id="${id}"]`)).toHaveCount(1);
  await page.goto("about:blank");
  await page.goto(`/#${shortId(id)}`);
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName("Ska Fiesta");
  await expect(sheet.locator(".sheet-title")).toBeFocused();
  // The token is plumbing: the address is the filter state again (the defaults), Back and ✕ leave the page
  // as it was.
  await expect(page).toHaveURL(/\/#art=concert,festival$/);
  await sheet.locator(".sheet-close").click();
  await expect(sheet).toBeHidden();
  const row = page.locator(`#list .show[data-id="${id}"] button.row`);
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
  // A link to a show that is gone: the note, the plain list (the first visit's Art), no sheet.
  await page.goto("about:blank");
  await page.goto("/#zzzzzzz");
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault);
  await expect(page.locator(".link-note")).toContainText("nicht mehr in der Agenda");
  await expect(page).toHaveURL(/\/#art=concert,festival$/);
  await expect(showSheet(page)).toBeHidden();
  // A skip-link anchor is no show link.
  await page.goto("about:blank");
  await page.goto("/#views");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(page.locator(".link-note")).toBeHidden();
  await expect(showSheet(page)).toBeHidden();
});

test("the content: date line, venue, acts, styles; Tickets green with its spoken «(öffnet externe Seite)»; «Infos beim Veranstalter» only when it leads elsewhere", async ({
  page,
}) => {
  await useFixture(page, { extra: [WITH_TICKETS, TICKETS_IS_URL] });
  await openList(page);
  let sheet = await openShow(page, WITH_TICKETS.id);
  await expect(sheet.locator(".show-when .sr")).toHaveText(/^[A-Z][a-z] \d{1,2}\. \S+ · 22:30$/);
  await expect(sheet.locator(".show-when > [aria-hidden]")).toHaveCount(1);
  await expect(sheet.locator(".show-venue")).toHaveText("Dachstock, Bern");
  await expect(sheet.locator(".show-venue img.crest")).toHaveAttribute("alt", "");
  await expect(sheet.locator(".show-genres")).toHaveText("Dub · Reggae");
  const tickets = sheet.locator('a[data-act="tickets"]');
  await expect(tickets).toHaveAttribute("href", WITH_TICKETS.tickets);
  await expect(tickets).toHaveAttribute("target", "_blank");
  await expect(tickets).toHaveAccessibleName("Tickets (öffnet externe Seite)");
  await expect(tickets.locator('[aria-hidden="true"]')).toHaveText(/↗/);
  // Dark text on the green (A13).
  const [fg, bg] = await tickets.evaluate((e) => [
    getComputedStyle(e).color,
    getComputedStyle(e).backgroundColor,
  ]);
  expect(fg).toBe("rgb(20, 17, 14)");
  expect(bg).toBe("rgb(30, 143, 78)");
  await expect(sheet.locator('[data-act="plan"]')).toHaveText(/In meinen Plan$/);
  await expect(sheet.locator('[data-act="cal"]')).toHaveText(/^In meinen Kalender/);
  await expect(sheet).not.toContainText("In Kalender");
  const organiser = sheet.locator('a[data-act="organiser"]');
  await expect(organiser).toHaveAttribute("href", WITH_TICKETS.url);
  await expect(organiser).toHaveAccessibleName("Infos beim Veranstalter (öffnet externe Seite)");
  await expect(sheet.locator('[data-act="share"]')).toHaveAccessibleName("Teilen");
  await expect(sheet.locator(".show-note")).toHaveText("Von KI gesammelt – bitte beim Veranstalter prüfen.");
  await page.keyboard.press("Escape");

  // Tickets and the organiser's page are the same address: one link, not two (A2).
  sheet = await openShow(page, TICKETS_IS_URL.id);
  await expect(sheet.locator('a[data-act="tickets"]')).toHaveAttribute("href", TICKETS_IS_URL.tickets);
  await expect(sheet.locator('[data-act="organiser"]')).toHaveCount(0);
  await expect(sheet.locator('[data-act="share"]')).toBeVisible();
  await page.keyboard.press("Escape");

  // No tickets: «Infos ↗» is the main button, and there is no second organiser link.
  sheet = await openShow(page, 0);
  await expect(sheet.locator('a[data-act="info"]')).toHaveAccessibleName("Infos (öffnet externe Seite)");
  await expect(sheet.locator('[data-act="organiser"], [data-act="tickets"]')).toHaveCount(0);
  // Sharing is one row in the sheet, nothing else: no WhatsApp, no list links.
  await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
});

// Where a button's label sits: the middle of its visible text (the spoken .sr text left out) and the middle of
// the button, in page pixels.
const labelLine = (loc) =>
  loc.evaluate((b) => {
    let top = Infinity;
    let bottom = -Infinity;
    const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      if (n.parentElement.closest(".sr") || !n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        top = Math.min(top, r.top);
        bottom = Math.max(bottom, r.bottom);
      }
    }
    const box = b.getBoundingClientRect();
    return { label: (top + bottom) / 2, middle: (box.top + box.bottom) / 2, top: box.top };
  });
// Every label in the middle of its button, and a pair side by side on one line: «＋ In meinen Plan» once sat
// 4 px above «In meinen Kalender» – Mein Plan's .plan padding (24 px over, 32 px under) reached the sheet's
// .show-btn.plan.
async function linedUp(buttons, what) {
  const lines = [];
  for (const b of buttons) lines.push(await labelLine(b));
  for (const [i, l] of lines.entries())
    expect(
      Math.abs(l.label - l.middle),
      `${what}: label ${i + 1} in the middle of its button`,
    ).toBeLessThanOrEqual(1);
  const [a, b] = lines.slice(-2);
  if (Math.abs(a.top - b.top) < 1)
    expect(Math.abs(a.label - b.label), `${what}: the pair's labels on one line`).toBeLessThanOrEqual(1);
}

test("the plan and calendar buttons line up: both labels on one line, planned or not, in the sheet and on a Mein-Plan card", async ({
  page,
}) => {
  await useFixture(page, { extra: [WITH_TICKETS] });
  await openList(page);
  const sheet = await openShow(page, WITH_TICKETS.id);
  const plan = sheet.locator('[data-act="plan"]');
  const buttons = [
    sheet.locator('a[data-act="tickets"]'),
    plan,
    sheet.locator('.show-pair [data-act="cal"]'),
  ];
  await linedUp(buttons, "«＋ In meinen Plan»");
  await plan.click();
  await expect(plan).toHaveText(/^✓\s*In deinem Plan$/);
  await linedUp(buttons, "«✓ In deinem Plan»");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await tab(page, "plan").click();
  const card = page.locator(`.plan-card[data-id="${WITH_TICKETS.id}"]`);
  await expect(card).toBeVisible();
  await linedUp([card.locator('[data-act="tickets"]'), card.locator('[data-act="cal"]')], "the card");
});

test.describe("«Teilen»", () => {
  test("with a share sheet: the title, a line with date and club, the #<short> link", async ({
    page,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      window.__shared = [];
      Object.defineProperty(Navigator.prototype, "share", {
        configurable: true,
        value(data) {
          window.__shared.push(data);
          return Promise.resolve();
        },
      });
    });
    await useFixture(page);
    await openList(page);
    const id = await page.locator("#list .show").first().getAttribute("data-id");
    const sheet = await openShow(page, 0);
    await sheet.locator('[data-act="share"]').click();
    await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
    const [data] = await page.evaluate(() => window.__shared);
    expect(data.title).toBe(ROOTS);
    expect(data.text).toMatch(/^Roots Night – [A-Z][a-z] \d{1,2}\.\d{1,2}\. 20:30 · Dachstock, Bern$/);
    expect(data.url).toBe(`${new URL(baseURL).origin}/#${shortId(id)}`);
    await expect(sheet.locator(".toast")).toBeHidden(); // the share sheet speaks for itself
  });

  test("without one: text and link go to the clipboard, and the toast says «Link kopiert»", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined });
      Object.defineProperty(Navigator.prototype, "clipboard", {
        configurable: true,
        get: () => ({
          writeText: (t) => {
            window.__copied = t;
            return Promise.resolve();
          },
        }),
      });
    });
    await useFixture(page);
    await openList(page);
    const id = await page.locator("#list .show").first().getAttribute("data-id");
    const sheet = await openShow(page, 0);
    await sheet.locator('[data-act="share"]').click();
    const toast = sheet.locator(".toast");
    await expect(toast).toHaveText("Link kopiert");
    await expect(toast).toHaveAttribute("role", "status");
    const copied = await page.evaluate(() => window.__copied);
    expect(copied).toMatch(new RegExp(`^Roots Night – .+ · Dachstock, Bern\\nhttp.+/#${shortId(id)}$`));
    await expect(sheet).toBeVisible(); // the sheet stays
  });

  test("with the clipboard failing: the toast shows the link as text to copy by hand", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined });
      Object.defineProperty(Navigator.prototype, "clipboard", {
        configurable: true,
        get: () => ({ writeText: () => Promise.reject(new DOMException("denied", "NotAllowedError")) }),
      });
    });
    await useFixture(page);
    await openList(page);
    const id = await page.locator("#list .show").first().getAttribute("data-id");
    const sheet = await openShow(page, 0);
    await sheet.locator('[data-act="share"]').click();
    const toast = sheet.locator(".toast");
    await expect(toast).toContainText("Kopieren ging nicht – hier ist der Link:");
    await expect(toast).not.toContainText("Link kopiert");
    const link = toast.locator(".toast-link");
    await expect(link).toHaveText(new RegExp(`/#${shortId(id)}$`));
    expect(await link.evaluate((e) => getComputedStyle(e).userSelect)).toBe("all");
  });
});

test("stale data: the footnote starts with «Stand» and the date of the data (A15)", async ({
  page,
  baseURL,
}) => {
  const errors = watchErrors(page, baseURL);
  await useFixture(page, { updated: new Date(NOW.getTime() - 5 * 86_400_000) });
  await openList(page);
  const sheet = await openShow(page, 0);
  await expect(sheet.locator(".show-note")).toHaveText(
    /^Stand \d{1,2}\. \S+ – Von KI gesammelt – bitte beim Veranstalter prüfen\.$/,
  );
  expect(errors).toEqual([]);
});
