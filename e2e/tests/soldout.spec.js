// Sold-out shows (#98): a show with `sold_out: true` says «Ausverkauft» / «Complet» / «Sold out» in its row,
// in its show sheet and on its Mein-Plan card, and its ticket shop stays reachable (waiting lists, resale)
// without the green of the main button an on-sale show's Tickets is (S8). The sheet has no green button at
// all then: the red plate with the word stands where Tickets (or «Infos ↗») would be, the shop is the first,
// muted link row «Ticketseite · Vielleicht mit Warteliste ↗», the organiser's page a row as usual. The
// Mein-Plan card shows the same plate (#138) and keeps its Tickets button, not green. Like every spec it runs
// on the small Android and the WebKit iPhones too.
const { test, expect, useFixture, plusDays, show, axe, showSheet, seedPlan, tab } = require("./helpers");

const SOLD_OUT = {
  ...show(plusDays(5), "Goodbye Tour", "Kaufleuten", ["reggae", "ska"]),
  tickets: "https://example.org/tickets/goodbye",
  sold_out: true,
};
const ON_SALE = {
  ...show(plusDays(6), "Ska Weekender", "Dachstock", ["ska"]),
  tickets: "https://example.org/tickets/weekender",
};
// Sold out without a ticket link: the organiser's page only (Dubquake X-Mas at Le Zoo, 2026-12-19).
const SOLD_OUT_NO_TICKETS = {
  ...show(plusDays(7), "Dub Quake", "Rote Fabrik", ["reggae"]),
  url: "https://example.org/rotefabrik/dubquake",
  sold_out: true,
};
// Sold out, the ticket link is the event page: one row, not two (A2).
const SOLD_OUT_ONE_PAGE = {
  ...show(plusDays(8), "Roots Revival", "Schüür", ["reggae"]),
  url: "https://example.org/schuur/roots",
  tickets: "https://example.org/schuur/roots",
  sold_out: true,
};

const row = (page, s) => page.locator(`#list .show[data-id="${s.id}"]`);
// The plate's visible word (in capitals, hidden from screen readers; a plain .sr copy speaks).
const word = (sheet) => sheet.locator('.show-buttons > .show-sold-out > [aria-hidden="true"]');
const card = (page, s) => page.locator(`.plan-card[data-id="${s.id}"]`);
// The same plate on a Mein-Plan card (#138), above the card's buttons.
const cardWord = (c) => c.locator('.card-sold-out.show-sold-out > [aria-hidden="true"]');
const style = (loc) =>
  loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { color: cs.color, background: cs.backgroundColor };
  });
const GREEN = { color: "rgb(20, 17, 14)", background: "rgb(30, 143, 78)" }; // #14110e on --green (A13)
const MUTED = "rgb(188, 174, 152)"; // --muted
const RED_TEXT = "rgb(255, 122, 110)"; // --red-text

// How the plate's visible word sits: the number of lines it takes and its room to the plate's inner edges.
const fit = (wordLoc) =>
  wordLoc.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()];
    const plate = el.parentElement;
    const cs = getComputedStyle(plate);
    const box = plate.getBoundingClientRect();
    const inner = {
      left: box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
      right: box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight),
    };
    return {
      lines: new Set(rects.map((r) => Math.round(r.top))).size,
      left: Math.min(...rects.map((r) => r.left)) - inner.left,
      right: inner.right - Math.max(...rects.map((r) => r.right)),
    };
  });

// No node of the accessibility tree is the word in capitals (Chromium puts text-transform into it).
async function noCaps(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const caps = nodes
    .filter((n) => !n.ignored)
    .map((n) => n.name?.value || "")
    .filter((n) => /^(AUSVERKAUFT|COMPLET|SOLD OUT)$/.test(n));
  expect(caps).toEqual([]);
}

async function open(page, s) {
  await row(page, s).locator("button.row").click();
  const sheet = showSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAccessibleName(s.title);
  return sheet;
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // no colour transition mid-read, calm rows for axe
  await useFixture(page, { extra: [SOLD_OUT, ON_SALE] });
});

test("a sold-out show says so in its row; its sheet leads with the word, not a green button, and keeps the shop as a muted row", async ({
  page,
}) => {
  await page.goto("/");
  const sold = row(page, SOLD_OUT);
  const sale = row(page, ON_SALE);
  await expect(sold).toHaveClass(/\bsold-out\b/);
  await expect(sold.locator(".row-meta .sold-out-word")).toHaveText("Ausverkauft");
  await expect(sold.locator("button.row")).toHaveAccessibleName(/Ausverkauft/);
  await expect(sale).not.toHaveClass(/\bsold-out\b/);
  await expect(sale.locator(".sold-out-word")).toHaveCount(0);

  // On sale: Tickets is the green main button.
  let sheet = await open(page, ON_SALE);
  await expect(sheet.locator(".show-sold-out")).toHaveCount(0);
  const onSale = sheet.locator('a.show-btn.go[data-act="tickets"]');
  await expect(onSale).toHaveAttribute("href", ON_SALE.tickets);
  await expect(onSale).not.toHaveClass(/\bsold-out\b/);
  expect(await style(onSale)).toEqual(GREEN);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // Sold out: no green button; the plate says it where Tickets would be, above the plan and calendar.
  sheet = await open(page, SOLD_OUT);
  const plate = sheet.locator(".show-buttons > .show-sold-out");
  await expect(word(sheet)).toHaveText("Ausverkauft");
  await expect(plate.locator(".sr")).toHaveText("Ausverkauft"); // the spoken copy (caps hidden)
  await expect(plate).toBeVisible();
  expect(await plate.evaluate((el) => [el.tagName, el === el.parentElement.firstElementChild])).toEqual([
    "P",
    true,
  ]);
  expect((await style(plate)).color).toBe(RED_TEXT);
  const plan = sheet.locator('[data-act="plan"]');
  expect((await plate.boundingBox()).y).toBeLessThan((await plan.boundingBox()).y);
  await expect(sheet.locator(".show-btn.go")).toHaveCount(0);
  await expect(sheet.locator('[data-act="info"]')).toHaveCount(0);
  await expect(sheet.getByRole("link", { name: /Ausverkauft/ })).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: /Ausverkauft/ })).toHaveCount(0);

  // The shop stays: the first link row, muted, with the reason it is there; then the organiser's page.
  const tickets = sheet.locator('a.show-link[data-act="tickets"]');
  await expect(tickets).toHaveCount(1);
  await expect(tickets).toBeVisible();
  await expect(tickets).toHaveAttribute("href", SOLD_OUT.tickets);
  await expect(tickets).toHaveAttribute("target", "_blank");
  // The spoken comma is a hidden span; the browsers put a space before it (« ?»).
  await expect(tickets).toHaveAccessibleName(
    /^Ticketseite ?, Vielleicht mit Warteliste \(öffnet externe Seite\)$/,
  );
  await expect(tickets.locator('[aria-hidden="true"]')).toHaveText("↗");
  const t = await style(tickets);
  expect(t.color).toBe(MUTED);
  expect(t.background).not.toBe(GREEN.background);
  const rows = sheet.locator(".show-links > li > .show-link");
  await expect(rows.first()).toHaveAttribute("data-act", "tickets");
  await expect(rows.nth(1)).toHaveAttribute("data-act", "organiser");
  await expect(rows.nth(1)).toHaveAttribute("href", SOLD_OUT.url);
  expect((await style(rows.nth(1))).color).not.toBe(MUTED); // only the shop is muted
  expect((await plan.boundingBox()).y).toBeLessThan((await tickets.boundingBox()).y);

  await axe(page, "the show sheet of a sold-out show");
});

// At 320 px (an iPhone SE or mini in Display Zoom) the word stays whole on one line in every language; on the
// iPhone SE WebKit project that is at 200 % text, where «AUSVERKAUFT» at the full display size does not fit and
// a break inside it left «AUSVERKAUF» (a clearance sale) over a lone «T». Chromium puts text-transform into
// the accessibility tree: the caps are hidden from it, and a plain copy speaks the word in normal case. The
// Mein-Plan card's plate (#138) is narrower than the sheet's – the card has its own padding – and must hold too.
test("at 320 px the plate's word stays whole on one line in DE, FR and EN, in the sheet and on the card, and is spoken in normal case", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await seedPlan(page, { [SOLD_OUT.id]: "interested" });
  for (const [lang, text] of [
    ["de", "Ausverkauft"],
    ["fr", "Complet"],
    ["en", "Sold out"],
  ]) {
    await page.goto(`/?lang=${lang}`);
    const sheet = await open(page, SOLD_OUT);
    await page.evaluate(() => document.fonts.ready);
    await expect(word(sheet)).toHaveText(text);
    await expect(sheet.locator(".show-sold-out > .sr")).toHaveText(text);
    const m = await fit(word(sheet));
    expect(m.lines, `«${text}» on one line`).toBe(1);
    expect(m.left, `«${text}» inside the plate (left)`).toBeGreaterThanOrEqual(-0.5);
    expect(m.right, `«${text}» inside the plate (right)`).toBeGreaterThanOrEqual(-0.5);
    if (browserName === "chromium") await noCaps(page);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await tab(page, "plan").click();
    const onCard = cardWord(card(page, SOLD_OUT));
    await expect(onCard).toHaveText(text);
    const c = await fit(onCard);
    expect(c.lines, `«${text}» on one line on the card`).toBe(1);
    expect(c.left, `«${text}» inside the card's plate (left)`).toBeGreaterThanOrEqual(-0.5);
    expect(c.right, `«${text}» inside the card's plate (right)`).toBeGreaterThanOrEqual(-0.5);
    if (browserName === "chromium") await noCaps(page);
  }
});

test("a sold-out show without tickets has no green «Infos ↗» either; a shop that is the event page is one row", async ({
  page,
}) => {
  await useFixture(page, { extra: [SOLD_OUT, ON_SALE, SOLD_OUT_NO_TICKETS, SOLD_OUT_ONE_PAGE] });
  await page.goto("/");
  for (const s of [SOLD_OUT_NO_TICKETS, SOLD_OUT_ONE_PAGE])
    await expect(row(page, s).locator(".row-meta .sold-out-word")).toHaveText("Ausverkauft");

  // Only the organiser's page: the plate, and the page as the «Infos beim Veranstalter» row.
  let sheet = await open(page, SOLD_OUT_NO_TICKETS);
  await expect(word(sheet)).toHaveText("Ausverkauft");
  await expect(sheet.locator(".show-btn.go, [data-act='info'], [data-act='tickets']")).toHaveCount(0);
  const organiser = sheet.locator('a.show-link[data-act="organiser"]');
  await expect(organiser).toHaveAttribute("href", SOLD_OUT_NO_TICKETS.url);
  await expect(organiser).toHaveAccessibleName("Infos beim Veranstalter (öffnet externe Seite)");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // The shop is the event page: the muted shop row only, no second link to the same address.
  sheet = await open(page, SOLD_OUT_ONE_PAGE);
  await expect(word(sheet)).toHaveText("Ausverkauft");
  await expect(sheet.locator(".show-btn.go")).toHaveCount(0);
  await expect(sheet.locator('a.show-link[data-act="tickets"]')).toHaveAttribute(
    "href",
    SOLD_OUT_ONE_PAGE.tickets,
  );
  await expect(sheet.locator('[data-act="organiser"]')).toHaveCount(0);
  await expect(sheet.locator(`a[href="${SOLD_OUT_ONE_PAGE.url}"]`)).toHaveCount(1);
});

test("a sold-out show's Mein-Plan card shows the sheet's plate; its Tickets (or Infos) stay but are not the green main button", async ({
  page,
}) => {
  await useFixture(page, { extra: [SOLD_OUT, ON_SALE, SOLD_OUT_NO_TICKETS] });
  await seedPlan(page, {
    [SOLD_OUT.id]: "interested",
    [ON_SALE.id]: "interested",
    [SOLD_OUT_NO_TICKETS.id]: "going",
  });
  await page.goto("/");
  await tab(page, "plan").click();
  await expect(page.locator(".plan-card")).toHaveCount(3);

  // On sale: Tickets is the green main button, no sold-out word.
  const sale = card(page, ON_SALE);
  await expect(sale.locator(".card-sold-out")).toHaveCount(0);
  const onSale = sale.locator('a.show-btn.go[data-act="tickets"]');
  await expect(onSale).toHaveAttribute("href", ON_SALE.tickets);
  await expect(onSale).not.toHaveClass(/\bsold-out\b/);
  expect(await style(onSale)).toEqual(GREEN);

  // Sold out: the red plate (a word, not a control) above the buttons; the Tickets button leads to the shop
  // but is not green.
  const sold = card(page, SOLD_OUT);
  const plate = sold.locator(".card-sold-out");
  await expect(cardWord(sold)).toHaveText("Ausverkauft");
  await expect(plate.locator(".sr")).toHaveText("Ausverkauft"); // the spoken copy (caps hidden)
  await expect(plate).toBeVisible();
  expect(await plate.evaluate((el) => el.tagName)).toBe("P");
  const p = await style(plate);
  expect(p.color).toBe(RED_TEXT);
  expect(p.background).not.toBe("rgba(0, 0, 0, 0)"); // the red tint of the sheet's plate
  await expect(sold.getByRole("link", { name: /Ausverkauft/ })).toHaveCount(0);
  await expect(sold.getByRole("button", { name: /Ausverkauft/ })).toHaveCount(0);
  const tickets = sold.locator('a.show-btn.go.sold-out[data-act="tickets"]');
  await expect(tickets).toBeVisible();
  const [pb, tb] = [await plate.boundingBox(), await tickets.boundingBox()];
  expect(pb.y + pb.height).toBeLessThanOrEqual(tb.y);
  await expect(tickets).toHaveAttribute("href", SOLD_OUT.tickets);
  const s = await style(tickets);
  expect(s.background).not.toBe(GREEN.background);
  expect(s.color).not.toBe(GREEN.color);

  // Sold out without tickets: the plate too, and its «Infos ↗» is not green either.
  await expect(cardWord(card(page, SOLD_OUT_NO_TICKETS))).toHaveText("Ausverkauft");
  const info = card(page, SOLD_OUT_NO_TICKETS).locator('a.show-btn.go.sold-out[data-act="info"]');
  await expect(info).toHaveAttribute("href", SOLD_OUT_NO_TICKETS.url);
  expect((await style(info)).background).not.toBe(GREEN.background);

  await axe(page, "Mein Plan with a sold-out card");
});

test("the list with a sold-out row passes axe", async ({ page }) => {
  await page.goto("/");
  await expect(row(page, SOLD_OUT)).toHaveClass(/\bsold-out\b/);
  await axe(page, "the list with a sold-out row");
});

for (const [lang, text, shop] of [
  ["fr", "Complet", /^Billetterie ?, Peut-être avec liste d'attente \(ouvre un site externe\)$/],
  ["en", "Sold out", /^Ticket page ?, Maybe with a waiting list \(opens an external site\)$/],
]) {
  test(`the sold-out word in ${lang.toUpperCase()}: «${text}»`, async ({ page }) => {
    await seedPlan(page, { [SOLD_OUT.id]: "interested" });
    await page.goto(`/?lang=${lang}`);
    const sold = row(page, SOLD_OUT);
    await expect(sold.locator(".row-meta .sold-out-word")).toHaveText(text);
    await expect(sold.locator("button.row")).toHaveAccessibleName(new RegExp(text));
    await expect(row(page, ON_SALE).locator(".sold-out-word")).toHaveCount(0);
    const sheet = await open(page, SOLD_OUT);
    await expect(word(sheet)).toHaveText(text);
    await expect(sheet.locator(".show-btn.go")).toHaveCount(0);
    await expect(sheet.locator('a.show-link[data-act="tickets"]')).toHaveAccessibleName(shop);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await tab(page, "plan").click();
    await expect(cardWord(card(page, SOLD_OUT))).toHaveText(text);
  });
}
