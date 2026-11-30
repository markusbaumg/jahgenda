// Sold-out shows (#98): a show with `sold_out: true` says «Ausverkauft» / «Complet» / «Sold out» in its row,
// and its Tickets link stays reachable (waiting lists, resale) but is not the green call to action that an
// on-sale show's Tickets link is on a phone. Tagged @phone: the green is a phone thing, so the small Android
// and the WebKit iPhone run it too.
const { test, expect } = require("@playwright/test");
const { useFixture, plusDays, show, axe } = require("./helpers");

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
const colour = (loc) => loc.evaluate((el) => getComputedStyle(el).color);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // no colour transition mid-read, calm rows for axe
  await useFixture(page, { extra: [SOLD_OUT, ON_SALE] });
});

test("@phone a sold-out row says so; its Tickets link stays but is not the green main action", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const sold = row(page, SOLD_OUT);
  const sale = row(page, ON_SALE);
  await expect(sold).toHaveClass(/\bsold-out\b/);
  await expect(sold.locator(".meta .sold-out-word")).toHaveText("Ausverkauft");
  await expect(sale).not.toHaveClass(/\bsold-out\b/);
  await expect(sale.locator(".sold-out-word")).toHaveCount(0);

  // Reachable: the link is there, leads to the shop and says in its name that the show is sold out.
  await sold.locator(".sold-out-word").hover(); // desktop shows a row's actions on hover only
  const tickets = sold.locator("a.act.tickets");
  await expect(tickets).toBeVisible();
  await expect(tickets).toHaveAttribute("href", SOLD_OUT.tickets);
  await expect(tickets).toHaveAttribute("aria-label", /^Tickets für Goodbye Tour \(Ausverkauft\) kaufen/);
  await expect(sale.locator("a.act.tickets")).toHaveAttribute(
    "aria-label",
    /^Tickets für Ska Weekender kaufen/,
  );

  // Not the main action: the sold-out Tickets link has the colour of the row's other actions. On a phone
  // an on-sale Tickets link is the green one in its line (on a desktop all actions are muted).
  const cal = (r) => r.locator('[data-act="cal"]');
  expect(await colour(tickets)).toBe(await colour(cal(sold)));
  if (isMobile) {
    expect(await colour(sale.locator("a.act.tickets"))).toBe("rgb(79, 208, 138)"); // --green-text
    expect(await colour(tickets)).not.toBe("rgb(79, 208, 138)");
  }

  await axe(page, "the list with a sold-out row");
});

for (const [lang, word] of [
  ["fr", "Complet"],
  ["en", "Sold out"],
]) {
  test(`@phone the sold-out word in ${lang.toUpperCase()}: «${word}»`, async ({ page }) => {
    await page.goto(`/?lang=${lang}`);
    const sold = row(page, SOLD_OUT);
    await expect(sold.locator(".meta .sold-out-word")).toHaveText(word);
    await expect(sold.locator("a.act.tickets")).toHaveAttribute("aria-label", new RegExp(`\\(${word}\\)`));
    await expect(row(page, ON_SALE).locator(".sold-out-word")).toHaveCount(0);
  });
}
