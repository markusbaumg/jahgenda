// Sold-out shows (#98): a show with `sold_out: true` says «Ausverkauft» / «Complet» / «Sold out» in its row,
// in its show sheet and on its Mein-Plan card, and the Tickets button of the sheet and the card stays
// reachable (waiting lists, resale) but is not the green main button an on-sale show's Tickets is (S8).
// Tagged @phone: the small Android and the WebKit iPhone run it too.
const { test, expect } = require("@playwright/test");
const { useFixture, plusDays, show, axe, showSheet, seedPlan, tab } = require("./helpers");

const SOLD_OUT = {
  ...show(plusDays(5), "Goodbye Tour", "Kaufleuten", ["reggae", "ska"]),
  tickets: "https://example.org/tickets/goodbye",
  sold_out: true,
};
const ON_SALE = {
  ...show(plusDays(6), "Ska Weekender", "Dachstock", ["ska"]),
  tickets: "https://example.org/tickets/weekender",
};

const row = (page, s) => page.locator(`#list .show[data-id="${s.id}"]`);
const card = (page, s) => page.locator(`.plan-card[data-id="${s.id}"]`);
const style = (loc) =>
  loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { color: cs.color, background: cs.backgroundColor };
  });
const GREEN = { color: "rgb(20, 17, 14)", background: "rgb(30, 143, 78)" }; // #14110e on --green (A13)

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

test("@phone a sold-out show says so in its row and sheet; its Tickets stay but are not the green main button", async ({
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

  // Sold out: the sheet says so; the Tickets button leads to the shop but is not green.
  sheet = await open(page, SOLD_OUT);
  await expect(sheet.locator(".show-sold-out")).toHaveText("Ausverkauft");
  const tickets = sheet.locator('a.show-btn.go.sold-out[data-act="tickets"]');
  await expect(tickets).toBeVisible();
  await expect(tickets).toHaveAttribute("href", SOLD_OUT.tickets);
  await expect(tickets).toHaveAccessibleName("Tickets (öffnet externe Seite)");
  const s = await style(tickets);
  expect(s.background).not.toBe(GREEN.background);
  expect(s.color).not.toBe(GREEN.color);

  await axe(page, "the show sheet of a sold-out show");
});

test("@phone a sold-out show's Mein-Plan card says so; its Tickets stay but are not the green main button", async ({
  page,
}) => {
  await seedPlan(page, { [SOLD_OUT.id]: "interested", [ON_SALE.id]: "interested" });
  await page.goto("/");
  await tab(page, "plan").click();
  await expect(page.locator(".plan-card")).toHaveCount(2);

  // On sale: Tickets is the green main button, no sold-out word.
  const sale = card(page, ON_SALE);
  await expect(sale.locator(".card-sold-out")).toHaveCount(0);
  const onSale = sale.locator('a.show-btn.go[data-act="tickets"]');
  await expect(onSale).toHaveAttribute("href", ON_SALE.tickets);
  await expect(onSale).not.toHaveClass(/\bsold-out\b/);
  expect(await style(onSale)).toEqual(GREEN);

  // Sold out: the card says so; the Tickets button leads to the shop but is not green.
  const sold = card(page, SOLD_OUT);
  await expect(sold.locator(".card-sold-out")).toHaveText("Ausverkauft");
  await expect(sold.locator(".card-sold-out")).toBeVisible();
  const tickets = sold.locator('a.show-btn.go.sold-out[data-act="tickets"]');
  await expect(tickets).toBeVisible();
  await expect(tickets).toHaveAttribute("href", SOLD_OUT.tickets);
  const s = await style(tickets);
  expect(s.background).not.toBe(GREEN.background);
  expect(s.color).not.toBe(GREEN.color);

  await axe(page, "Mein Plan with a sold-out card");
});

test("@phone the list with a sold-out row passes axe", async ({ page }) => {
  await page.goto("/");
  await expect(row(page, SOLD_OUT)).toHaveClass(/\bsold-out\b/);
  await axe(page, "the list with a sold-out row");
});

for (const [lang, word] of [
  ["fr", "Complet"],
  ["en", "Sold out"],
]) {
  test(`@phone the sold-out word in ${lang.toUpperCase()}: «${word}»`, async ({ page }) => {
    await seedPlan(page, { [SOLD_OUT.id]: "interested" });
    await page.goto(`/?lang=${lang}`);
    const sold = row(page, SOLD_OUT);
    await expect(sold.locator(".row-meta .sold-out-word")).toHaveText(word);
    await expect(row(page, ON_SALE).locator(".sold-out-word")).toHaveCount(0);
    const sheet = await open(page, SOLD_OUT);
    await expect(sheet.locator(".show-sold-out")).toHaveText(word);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await tab(page, "plan").click();
    await expect(card(page, SOLD_OUT).locator(".card-sold-out")).toHaveText(word);
  });
}
