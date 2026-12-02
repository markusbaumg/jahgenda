// The list: loads with month headings (real data), the search filters it (fixture; the filter line and its
// sheets are filters.spec.js); the data stamp
// in plain words, «Dieses Wochenende» and the centred About photo (plan S2); the list end (S7).
const {
  test,
  expect,
  FIXTURE,
  TODAY,
  NOW,
  useFixture,
  openList,
  results,
  search,
  pickWas,
  show,
  plusDays,
  iso,
  tab,
  openInfo,
  rememberFilters,
  ALL_TYPES,
} = require("./helpers");

test("loads the real data and groups shows by month", async ({ page }) => {
  await page.goto("/");
  const loaded = page.locator("#list .show, #status .big").first();
  await expect(loaded).toBeVisible();
  test.skip(await page.locator("#status .big").isVisible(), "no upcoming shows in data/shows.json today");
  const headings = page.locator("#list h2.month");
  expect(await headings.count()).toBeGreaterThan(0);
  await expect(headings.first()).toHaveText(/\d{4}$/); // "Oktober 2026"
  await expect(results(page)).toHaveText(/^\d+ Shows? · Konzert · Festival$/); // the first visit's Art
  // The real data may be fresh or a few days old: either way the stamp is plain words.
  await expect(page.locator("#updated")).toHaveText(
    /^(Aktualisiert (heute um \d{2}:\d{2}|gestern|vorgestern|vor \d Tagen)|Zuletzt aktualisiert am .+)$/,
  );
});

test.describe("the data stamp (plan S2)", () => {
  // Days before the page's clock (helpers.js sets it to noon of a fixed «today»).
  const ago = (days) => new Date(NOW.getTime() - days * 86_400_000);

  test("fresh data: one plain stamp line at the list end and in Info, nothing above the list", async ({
    page,
  }) => {
    await useFixture(page);
    await openList(page);
    await expect(page.locator("#updated")).toHaveText(/^Aktualisiert heute um \d{2}:\d{2}$/);
    await expect(page.locator("#stamp-note")).toHaveCount(0);
    // The Info sheet carries the feeds, the mail address and the languages – no Roadmap or GitHub.
    const info = await openInfo(page);
    await expect(info.locator(".info-stamp")).toHaveText(
      (await page.locator("#updated").textContent()) || "",
    );
    await expect(info.getByRole("link", { name: /Roadmap|GitHub/ })).toHaveCount(0);
    await expect(info.getByRole("link", { name: "info@jahgenda.ch" })).toBeAttached();
    // The language buttons are 44 px targets (read as the sheet settles: 43.99994 on CI, 2026-12-01 – the
    // 0.05 px tolerance of phone.spec.js).
    for (const b of await info.locator(".lang-switch button").all()) {
      const box = await b.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44 - 0.05);
      expect(box.height).toBeGreaterThanOrEqual(44 - 0.05);
    }
  });

  // DE · FR · EN sit in their own row of the Info sheet now; their 44 px targets once reached up over the
  // letters of «Kalender abonnieren» in the footer bar, and a tap there switched the language. The feed
  // links and «Adresse kopieren» count as links too.
  test("the language targets never cover the links of the Info sheet", async ({ page, hasTouch }) => {
    await useFixture(page);
    await openList(page);
    const info = await openInfo(page);
    await info.locator(".info-lang").scrollIntoViewIfNeeded();
    const report = await page.evaluate(() => {
      const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const buttons = [...document.querySelectorAll(".info .lang-switch button")].map((b) =>
        b.getBoundingClientRect(),
      );
      const out = [];
      for (const a of document.querySelectorAll(".info .info-row a, .info .info-row .linkish")) {
        a.scrollIntoView({ block: "center", behavior: "instant" });
        const box = a.getBoundingClientRect();
        if (buttons.some((b) => meet(box, b)))
          out.push(`${a.textContent}: target overlaps a language button`);
        // Along the bottom edge of its letters, every point belongs to the link.
        const range = document.createRange();
        range.selectNodeContents(a);
        for (const text of range.getClientRects()) {
          for (let x = text.left + 1; x < text.right - 1; x += 4) {
            const hit = document.elementFromPoint(x, text.bottom - 1);
            if (hit?.closest("a, button") !== a)
              out.push(`${a.textContent} at x ${Math.round(x)}: ${hit?.className}`);
          }
        }
      }
      return out;
    });
    expect(report).toEqual([]);
    if (!hasTouch) return;
    // A real tap on the lower edge of the letters of the mail address reaches the link (kept from opening
    // the mail app), never a language button.
    const link = info.getByRole("link", { name: "info@jahgenda.ch" });
    await link.scrollIntoViewIfNeeded();
    await link.evaluate((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        a.dataset.tapped = "1";
      }),
    );
    const spot = await link.evaluate((a) => {
      const range = document.createRange();
      range.selectNodeContents(a);
      const r = range.getBoundingClientRect();
      return { x: r.left + 20, y: r.bottom - 2 };
    });
    await page.touchscreen.tap(spot.x, spot.y);
    await expect(link).toHaveAttribute("data-tapped", "1");
    await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
  });

  test("three days old: still relative, no line above the list", async ({ page }) => {
    await useFixture(page, { updated: ago(3) });
    await openList(page);
    await expect(page.locator("#updated")).toHaveText("Aktualisiert vor 3 Tagen");
    await expect(page.locator("#stamp-note")).toHaveCount(0);
  });

  test("older than three days: the stale line above the first month and at the list end", async ({
    page,
  }) => {
    await useFixture(page, { updated: ago(5) });
    await openList(page);
    const note = page.locator("#stamp-note");
    await expect(note).toHaveText(
      /^Zuletzt aktualisiert am \d{1,2}\. \S+ – manches ist vielleicht nicht mehr aktuell$/,
    );
    await expect(page.locator("#updated")).toHaveText((await note.textContent()) || "");
    const line = await note.boundingBox();
    const month = await page.locator("#list h2.month").first().boundingBox();
    expect(line.y + line.height).toBeLessThanOrEqual(month.y);
  });
});

test("the coming weekend's days say «Dieses Wochenende» in their strip", async ({ page }) => {
  // A show on the Sunday of the coming (or running) weekend, so the strip has a day to stand on.
  const sunday = plusDays((7 - TODAY.getDay()) % 7);
  await useFixture(page, { extra: [show(sunday, "Sunday Dub", "Dachstock", ["dub"])] });
  await openList(page);
  const day = page.locator(`#list .day[data-date="${iso(sunday)}"]`);
  await expect(day.locator(".day-strip .strip-weekend")).toHaveText("Dieses Wochenende");
  await expect(day.getByRole("heading", { level: 3 })).toHaveAccessibleName(/ – Dieses Wochenende$/);
  await expect(page.locator("#list .rule-weekend")).toHaveCount(0);
});

// The photo of «Über Jahgenda» sits in the middle on phones (point 9), in the Info sheet now.
for (const width of [390, 360]) {
  test(`the About photo is centred under its heading at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await useFixture(page);
    await openList(page);
    const info = await openInfo(page);
    const photo = info.locator(".about-photo");
    await photo.scrollIntoViewIfNeeded();
    const p = await photo.boundingBox();
    const h = await info.locator("#about-title").boundingBox();
    expect(Math.abs(p.x + p.width / 2 - (h.x + h.width / 2))).toBeLessThanOrEqual(2);
  });
}

// The list end (PLAN §3.1 A, S7): «Das sind alle 5 Shows.» – «… dieser Auswahl.» while the Art leaves shows
// out –, what the Art leaves out (filter-memory.spec.js), one link to the Info sheet, the stamp.
test("the list end counts the shows and opens Info; Kontakt is a real mailto: link", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  const end = page.locator("#foot");
  await expect(end.locator(".end-all")).toHaveText(
    `Das sind alle ${FIXTURE.byDefault} Shows dieser Auswahl.`,
  );
  await expect(end.locator("[data-hidden-types]")).toHaveText("1 weitere Show: Soundsystem & DJ · Zeigen");
  // A filter: the count is the shown list's.
  await pickWas(page, { stil: "ska" });
  await expect(end.locator(".end-all")).toHaveText(`Das sind alle ${FIXTURE.ska} Shows.`);
  await expect(end.locator("[data-hidden-types]")).toHaveCount(0); // no Ska show is left out by the Art
  await pickWas(page, { stil: "" }); // off again
  await search(page, "Ska Fiesta");
  await expect(end.locator(".end-all")).toHaveText("Das ist die einzige Show.");
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(end.locator(".end-all")).toHaveText(
    `Das sind alle ${FIXTURE.byDefault} Shows dieser Auswahl.`,
  );
  const link = end.getByRole("button", { name: "Über Jahgenda · Kontakt" });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  const info = page.locator("dialog.sheet-info");
  await expect(info).toBeVisible();
  await expect(info.getByRole("heading", { name: "Jahgenda", level: 2 })).toBeFocused();
  await expect(info.locator(".info-contact")).toHaveText(/^Show fehlt oder falsch\? info@jahgenda\.ch$/);
  await expect(info.getByRole("link", { name: "info@jahgenda.ch" })).toHaveAttribute(
    "href",
    "mailto:info@jahgenda.ch",
  );
  // ✕ closes it, the focus goes back to the link at the list end.
  await info.locator(".sheet-close").click();
  await expect(info).toBeHidden();
  await expect(link).toBeFocused();
  // Under the calendar there is no list to count.
  await tab(page, "calendar").click();
  await expect(end.locator(".end-all")).toHaveCount(0);
  await expect(end.locator(".end-info")).toBeVisible();
});

// A visitor who chose every type: nothing is left out, so the count is all of them, plainly.
test("the list end under every type: «Das sind alle N Shows.» and no offer", async ({ page }) => {
  await useFixture(page);
  await rememberFilters(page, ALL_TYPES);
  await openList(page);
  const end = page.locator("#foot");
  await expect(end.locator(".end-all")).toHaveText(`Das sind alle ${FIXTURE.upcoming} Shows.`);
  await expect(end.locator("[data-hidden-types]")).toHaveCount(0);
});

test.describe("with fixture data", () => {
  test.beforeEach(async ({ page }) => {
    await useFixture(page);
    await openList(page);
  });

  test("a reload and Back from another page land where the visitor was, not at the end", async ({ page }) => {
    // The browser's own restoration lands in the skeleton page and scroll anchoring then drags the visitor to
    // the footer as the list is inserted; the page remembers the offset itself (history.state).
    // A short window, so the fixture list scrolls well past 400 px on every test day (the calm filter line of
    // S9 made the page shorter: on Sun 2026-11-29 a 1280×800 desktop could scroll only 358 px).
    await page.setViewportSize({ width: page.viewportSize().width, height: 560 });
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(600); // the offset is written once the scrolling stops
    await page.reload();
    await expect(page.locator("#list .show").first()).toBeAttached();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(360);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(440);
    await page.evaluate(() => window.scrollTo(0, 300));
    await page.waitForTimeout(600);
    await page.goto("/log.html");
    // log.html replaces itself with the Mischpult: Back only once that page is in (WebKit cancels a Back
    // that lands while the redirect is still loading – «Frame load interrupted»).
    await page.waitForURL(/mischpult\.html#laeufe$/);
    await page.waitForLoadState("load");
    await page.goBack();
    await expect(page.locator("#list .show").first()).toBeAttached();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(260);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(340);
  });

  // The search runs over every type here: the visitor chose «Alle» in Was (the Art is Was's business, and the
  // soundsystem night is the one «dub» and «station» find).
  test("search filters by title, venue and town", async ({ page }) => {
    const rows = page.locator("#list .show");
    await expect(rows).toHaveCount(FIXTURE.byDefault);
    await pickWas(page, { art: "" });
    await expect(rows).toHaveCount(FIXTURE.upcoming);
    await expect(results(page)).toHaveText(`${FIXTURE.upcoming} Shows`);

    await search(page, "Dub Station");
    await expect(rows).toHaveCount(1);
    await expect(results(page)).toHaveText("1 Show · «Dub Station»");
    await expect(page.locator("#search-open")).toHaveAccessibleName("Suche: «Dub Station»");

    await search(page, "luzern");
    await expect(rows).toHaveCount(FIXTURE.perRegion.zentral);

    // Accents and umlauts do not matter, nor the order of the words; a canton's code or French name,
    // the spoken short names of the big towns and the venue work too; a style word is whole.
    const zh = FIXTURE.perRegion.zuerich;
    const cases = [
      ["zurich", zh],
      ["zuerich", zh],
      ["Züri", zh],
      ["ZH", zh],
      ["Zurich reggae", 1],
      ["station dub", 1],
      ["lozärn", FIXTURE.perRegion.zentral],
      ["dachstock", 2],
      ["rocksteady", 1],
      ["rock", 1],
    ];
    for (const [q, n] of cases) {
      await search(page, q);
      await expect(rows, q).toHaveCount(n);
    }

    await search(page, "xyzzy");
    await expect(page.locator("#status .big")).toHaveText("Nichts gefunden für «xyzzy»"); // names the cause
    // A search alone: the one button clears it.
    const clear = page.locator("#status #reset");
    await expect(clear).toHaveText("Suche löschen");
    await clear.click();
    await expect(rows).toHaveCount(FIXTURE.upcoming);
    await expect(page.locator("#search-open .fl-word")).toHaveText("Suche");
  });
});
