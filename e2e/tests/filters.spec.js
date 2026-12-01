// The calm filter line (PLAN §3.1 B–E, story S9): «Suche · Wann · Wo · Was», the three sheets, the result
// line, the hidden status, the empty state and the filter state in the URL hash (PLAN §6) – old links
// rewritten once. There is no button that copies or shares the hash (sharing is cut, 2026-11-30).
// Date-sensitive: CI runs it again on two edge days (validate.yml, E2E_TODAY).
const {
  test,
  expect,
  TODAY,
  FIXTURE,
  iso,
  plusDays,
  nextMonth,
  fixtureShows,
  useFixture,
  openList,
  results,
  resultLine,
  openFilter,
  openInfo,
  filterClosed,
  pickWann,
  pickWo,
  pickWas,
  search,
  tab,
  show,
} = require("./helpers");
const { shortId } = require("../../src/lib/hash.js");

const rows = (page) => page.locator("#list .show");
const upcoming = fixtureShows().filter((s) => s.date >= iso(TODAY));
const within = (from, to) => upcoming.filter((s) => s.date >= iso(from) && s.date <= iso(to)).length;
// «Dieses Wochenende» (PLAN §5.4): Monday to Thursday the coming Fr–So, from Friday on today to Sunday.
const dow = TODAY.getDay();
const WEEKEND = [dow === 0 || dow >= 5 ? TODAY : plusDays(5 - dow), plusDays((7 - dow) % 7)];
const IN30 = plusDays(29);
const nShows = (n) => `${n} Show${n === 1 ? "" : "s"}`;
// «Mi 14. Okt.», «Fr 16.–So 18. Okt.» – the page's own formats, from the browser's Intl (de-CH).
const dates = (page, a, b) =>
  page.evaluate(
    ([x, y]) => {
      const day = (t) => new Date(`${t}T00:00`);
      const dow = (d) => new Intl.DateTimeFormat("de-CH", { weekday: "short" }).format(d).replace(".", "");
      const dm = (d) => new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short" }).format(d);
      const one = (d) => `${dow(d)} ${dm(d)}`;
      const [a, b] = [day(x), day(y || x)];
      if (x === (y || x)) return one(a);
      return a.getMonth() === b.getMonth() ? `${dow(a)} ${a.getDate()}.–${one(b)}` : `${one(a)} – ${one(b)}`;
    },
    [iso(a), b ? iso(b) : ""],
  );

test("Wann: every option with its dates and count; one tap chooses, closes, and the control shows the word", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  await expect(page.locator("#toggle-when")).toHaveAccessibleName("Wann");
  let sheet = await openFilter(page, "when");
  await expect(sheet.locator(".sheet-title")).toHaveText("Wann?");
  const opt = (v) => sheet.locator(`[data-wann="${v}"]`);
  await expect(opt("")).toHaveAttribute("aria-pressed", "true");
  await expect(opt("").locator(".opt-label")).toHaveText("Alle kommenden Shows");
  await expect(opt("").locator(".opt-check")).toHaveText("✓");
  await expect(opt("")).toHaveAccessibleName(
    new RegExp(`^Alle kommenden Shows\\s*,\\s*${nShows(FIXTURE.upcoming)}$`),
  );
  await expect(opt("today").locator(".opt-label")).toHaveText(`Heute · ${await dates(page, TODAY)}`);
  await expect(opt("today").locator(".opt-n")).toHaveText(", 1 Show");
  await expect(opt("weekend").locator(".opt-label")).toHaveText(
    `Dieses Wochenende · ${await dates(page, ...WEEKEND)}`,
  );
  const nWeekend = within(...WEEKEND);
  await expect(opt("weekend").locator(".opt-n")).toContainText(String(nWeekend));
  await expect(opt("weekend")).toHaveClass(nWeekend ? /^(?!.*\bnone\b)/ : /\bnone\b/); // 0 is dimmed
  // A11: «Nächste 30 Tage · bis Di 29. Dez.» in place of «Nächste 7 Tage».
  await expect(opt("30").locator(".opt-label")).toHaveText(
    `Nächste 30 Tage · bis ${await dates(page, IN30)}`,
  );
  await expect(opt("30").locator(".opt-n")).toContainText(String(within(TODAY, IN30)));
  await expect(sheet.locator('[data-wann="7"], [data-wann="tomorrow"]')).toHaveCount(0);
  // Monat: a chip for every month with upcoming shows, the year spoken.
  const months = [...new Set(upcoming.map((s) => s.date.slice(0, 7)))];
  await expect(sheet.locator(".month-chips .chip")).toHaveCount(months.length);
  const next = iso(nextMonth(1)).slice(0, 7);
  await expect(opt(next)).toHaveAccessibleName(new RegExp(`\\b${next.slice(0, 4)}$`));
  await expect(sheet.locator("[data-wann-calendar]")).toHaveText(/^Bestimmter Tag\? Im Kalender wählen/);

  // Dieses Wochenende: the control says «Wochenende», never «Dieses Wochenende» (A10).
  await opt("weekend").click();
  await filterClosed(page, "when");
  const when = page.locator("#toggle-when");
  await expect(when.locator(".fl-val")).toHaveText("Wochenende");
  await expect(when).toHaveClass(/\bon\b/);
  await expect(when).toHaveAccessibleName("Wann: Wochenende");
  await expect(when).toBeFocused(); // the focus is back on the control
  await expect(page).toHaveURL(/#wann=weekend$/);
  await expect(rows(page)).toHaveCount(nWeekend);
  if (nWeekend) {
    await expect(resultLine(page)).toHaveText(
      `${nShows(nWeekend)} · ${await dates(page, ...WEEKEND)} · Zurücksetzen`,
    );
    await expect(results(page)).toHaveText(`${nShows(nWeekend)} · Dieses Wochenende`);
  }

  // Nächste 30 Tage.
  await pickWann(page, "30");
  await expect(when.locator(".fl-val")).toHaveText("30 Tage");
  await expect(when).toHaveAccessibleName("Wann: 30 Tage");
  await expect(page).toHaveURL(/#wann=30$/);
  await expect(rows(page)).toHaveCount(within(TODAY, IN30));
  await expect(resultLine(page)).toContainText(`bis ${await dates(page, IN30)}`);
  await expect(results(page)).toHaveText(`${nShows(within(TODAY, IN30))} · Nächste 30 Tage`);

  // A month: its name on the control, with its year in the name.
  await pickWann(page, next);
  const monthName = await page.evaluate(
    (m) => new Intl.DateTimeFormat("de-CH", { month: "long" }).format(new Date(`${m}-01T00:00`)),
    next,
  );
  await expect(when.locator(".fl-val")).toHaveText(monthName);
  await expect(when).toHaveAccessibleName(`Wann: ${monthName} ${next.slice(0, 4)}`);
  await expect(page).toHaveURL(new RegExp(`#wann=${next}$`));
  await expect(rows(page)).toHaveCount(upcoming.filter((s) => s.date.startsWith(next)).length);
  sheet = await openFilter(page, "when");
  await expect(opt(next)).toHaveAttribute("aria-pressed", "true");

  // «Bestimmter Tag?»: the Kalender tab.
  await sheet.locator("[data-wann-calendar]").click();
  await filterClosed(page, "when");
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(page).toHaveURL(/view=calendar$/);
  // The tab is written into the entry under the sheet, not the sheet's own: Back from a later sheet stays
  // on Kalender (it once landed on Liste).
  await expect.poll(() => page.evaluate(() => history.state && history.state.view)).toBe("calendar");
  const info = await openInfo(page);
  await page.goBack();
  await expect(info).toBeHidden();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
});

test("Wo: Ganze Schweiz and all 7 regions with their towns, 0 dimmed; one tap filters", async ({ page }) => {
  await useFixture(page, {
    extra: [
      // A place abroad joins its neighbour region (PLAN §5.3): Konstanz is Ostschweiz.
      {
        ...show(plusDays(4), "Konstanz Dub", "Dachstock", ["dub"]),
        id: `${iso(plusDays(4))}-konstanz-dub-konstanz`,
        city: "Konstanz",
        canton: "D",
      },
    ],
  });
  await openList(page);
  const sheet = await openFilter(page, "where");
  await expect(sheet.locator(".sheet-title")).toHaveText("Wo?");
  const labels = [
    "Ganze Schweiz",
    "Zürich",
    "Bern & Solothurn",
    "Basel & Aargau",
    "Zentralschweiz",
    "Ostschweiz",
    "Romandie",
    "Tessin",
  ];
  const opts = sheet.locator(".opt");
  await expect(opts).toHaveCount(8); // all 7 regions always, A9
  for (let i = 0; i < labels.length; i++) await expect(opts.nth(i)).toContainText(labels[i]);
  const want = { ...FIXTURE.perRegion, ost: 1 };
  for (const [slug, n] of Object.entries(want)) {
    const o = sheet.locator(`[data-wo="${slug}"]`);
    await expect(o.locator(".opt-n")).toContainText(String(n));
    if (n) await expect(o).not.toHaveClass(/\bnone\b/);
    else await expect(o).toHaveClass(/\bnone\b/); // dimmed, never hidden
  }
  // The town line (A9): the busiest towns first; a region without a show names its cantons.
  await expect(sheet.locator('[data-wo="zuerich"] .opt-towns')).toHaveText("Zürich");
  await expect(sheet.locator('[data-wo="bern"] .opt-towns')).toHaveText("Bern");
  await expect(sheet.locator('[data-wo="ost"] .opt-towns')).toHaveText("Konstanz");
  await expect(sheet.locator('[data-wo="tessin"] .opt-towns')).toHaveText("Tessin");
  await expect(sheet.locator('[data-wo="basel"] .opt-towns')).toHaveText(
    "Basel-Stadt, Basel-Landschaft, Aargau",
  );
  await expect(sheet.locator('[data-wo="bern"]')).toHaveAccessibleName(
    /^Bern & Solothurn\s*,\s*Bern\s*,\s*2 Shows$/,
  );
  await expect(sheet.locator('[data-wo=""]')).toHaveAttribute("aria-pressed", "true");

  await sheet.locator('[data-wo="bern"]').click();
  await filterClosed(page, "where");
  const where = page.locator("#toggle-where");
  await expect(where.locator(".fl-val")).toHaveText("Bern & Solothurn");
  await expect(where).toHaveAccessibleName("Wo: Bern & Solothurn");
  await expect(page).toHaveURL(/#wo=bern$/);
  await expect(rows(page)).toHaveCount(2);
  await expect(resultLine(page)).toHaveText("2 Shows · Bern & Solothurn · Zurücksetzen");
  await expect(results(page)).toHaveText("2 Shows · Bern & Solothurn");

  await pickWo(page, "ost");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Konstanz Dub");
  await pickWo(page, "zentral");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Ska Fiesta");
  await pickWo(page, "");
  await expect(page).not.toHaveURL(/#./);
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming + 1);
  await expect(where.locator(".fl-val")).toHaveText("Wo");
  await expect(resultLine(page)).toHaveCount(0); // only while filtered
});

test("Was: Art and Stil groups with counts; a chip applies at once, the gold button closes", async ({
  page,
}) => {
  await useFixture(page, {
    extra: [show(plusDays(5), "Dancehall Mood Party", "Kaufleuten", ["dancehall"], "23:00")],
  });
  await openList(page);
  const sheet = await openFilter(page, "what");
  await expect(sheet.locator(".sheet-title")).toHaveText("Was?");
  await expect(sheet.getByRole("group", { name: "Art" })).toBeVisible();
  await expect(sheet.getByRole("group", { name: "Stil" })).toBeVisible();
  const chip = (key, v) => sheet.locator(`[data-was="${key}"][data-value="${v}"]`);
  await expect(sheet.locator('[data-was="art"]')).toHaveText([
    "Alle",
    `Konzert, ${nShows(FIXTURE.perType.concert)}`,
    `Soundsystem & DJ, ${nShows(FIXTURE.perType.soundsystem)}`,
    "Party, 1 Show",
    "Festival, 0 Shows",
  ]);
  await expect(chip("art", "festival")).toHaveClass(/\bnone\b/);
  await expect(chip("art", "party")).toHaveAccessibleName(/^Party\s*, 1 Show$/);
  await expect(sheet.locator('[data-was="stil"]')).toHaveText([
    "Alle",
    `Reggae, ${nShows(FIXTURE.perStyle.reggae + 1)}`, // + the party (dancehall is Reggae)
    `Dub, ${nShows(FIXTURE.perStyle.dub)}`,
    `Ska, ${nShows(FIXTURE.perStyle.ska)}`,
  ]);
  const button = sheet.locator(".was-show");
  await expect(button).toHaveText(`${FIXTURE.upcoming + 1} Shows anzeigen`);
  // A tap filters at once (the list behind and the button count with it).
  await chip("art", "soundsystem").click();
  await expect(chip("art", "soundsystem")).toHaveAttribute("aria-pressed", "true");
  await expect(button).toHaveText("1 Show anzeigen");
  await expect(page).toHaveURL(/#art=soundsystem$/);
  // The other group counts under the chosen type.
  await expect(chip("stil", "dub")).toContainText("1");
  await expect(chip("stil", "ska")).toHaveClass(/\bnone\b/);
  await button.click();
  await filterClosed(page, "what");
  const what = page.locator("#toggle-what");
  await expect(what.locator(".fl-val")).toHaveText("Soundsystem & DJ");
  await expect(what).toHaveAccessibleName("Was: Soundsystem & DJ");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Dub Station");

  await pickWas(page, { art: "party" });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Dancehall Mood Party");
  await pickWas(page, { art: "concert", stil: "ska" });
  await expect(what.locator(".fl-val")).toHaveText("Konzert · Ska");
  await expect(what).toHaveAccessibleName("Was: Konzert · Ska");
  await expect(page).toHaveURL(/#art=concert&stil=ska$/);
  await expect(rows(page)).toHaveCount(FIXTURE.ska);
  await pickWas(page, { art: "", stil: "reggae" });
  await expect(rows(page)).toHaveCount(FIXTURE.perStyle.reggae + 1);
  await pickWas(page, { stil: "dub" });
  await expect(rows(page)).toHaveCount(FIXTURE.perStyle.dub);
});

test("Zurücksetzen: every filter goes, the status says so and the focus is on «Wann» (A10)", async ({
  page,
}) => {
  await useFixture(page);
  await page.goto("/#wo=zuerich&stil=ska");
  await expect(rows(page)).toHaveCount(2); // Rocksteady Social + Next Month Ska
  await expect(resultLine(page)).toHaveText("2 Shows · Zürich · Ska · Zurücksetzen");
  await expect(page.locator("#toggle-where")).toHaveAccessibleName("Wo: Zürich");
  await expect(page.locator("#toggle-what")).toHaveAccessibleName("Was: Ska");
  await resultLine(page).getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming);
  await expect(page).not.toHaveURL(/#./);
  await expect(page.locator("#toggle-when")).toBeFocused();
  await expect(results(page)).toHaveText(`${FIXTURE.upcoming} Shows, Filter zurückgesetzt`);
  await expect(resultLine(page)).toHaveCount(0);
  for (const id of ["#toggle-when", "#toggle-where", "#toggle-what"])
    await expect(page.locator(id)).not.toHaveClass(/\bon\b/);
  // The next change speaks the selection again.
  await pickWo(page, "bern");
  await expect(results(page)).toHaveText("2 Shows · Bern & Solothurn");
});

test("Suche: the field opens in place, Enter closes the keyboard, «Abbrechen» goes back; «ska» is no «Skarra»", async ({
  page,
}) => {
  await useFixture(page, {
    extra: [show(plusDays(6), "Skarra Mucci", "Dachstock", ["reggae", "dancehall"])],
  });
  await openList(page);
  const open = page.locator("#search-open");
  await expect(open).toHaveAccessibleName("Suche");
  await search(page, "ska");
  // Enter: the keyboard is down (nothing is focused in the field), the line is back and the focus is on
  // «Suche» again – the new one, drawn with the term.
  await expect(page.locator("#q")).not.toBeFocused();
  await expect(page.locator(".fl-controls")).toBeVisible();
  await expect(open).toBeFocused();
  await expect(open.locator(".fl-val")).toHaveText("«ska»");
  await expect(open).toHaveAccessibleName("Suche: «ska»");
  await expect(page).toHaveURL(/#q=ska$/);
  // A style word is whole (A12): the shows with the word or the genre «ska», not «Skarra Mucci» (and not
  // Rocksteady Social: the search reads words, the Stil «Ska» reads families).
  await expect(rows(page)).toHaveCount(2); // Ska Fiesta, Next Month Ska
  await expect(page.locator("#list")).not.toContainText("Skarra");
  await expect(resultLine(page)).toHaveText("2 Shows · «ska» · Zurücksetzen");
  await search(page, "skar");
  await expect(open).toBeFocused();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Skarra Mucci");

  // «Abbrechen» puts back the search the field opened with.
  await open.click();
  await page.locator("#q").fill("zzz");
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.locator("#q")).toBeHidden();
  await expect(open.locator(".fl-val")).toHaveText("«skar»");
  await expect(rows(page)).toHaveCount(1);
  // ✕ clears it and the focus stays on «Suche».
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming + 1);
  await expect(page.locator("#search-open")).toBeFocused();
  await expect(page).not.toHaveURL(/#./);
  // Region names find their shows (A12): «Tessin» none here, «zentralschweiz» Luzern.
  await search(page, "zentralschweiz");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Ska Fiesta");
});

test("the empty state: «Nichts gefunden für …», its reset, and the next show inside Wo, Was and the search", async ({
  page,
}) => {
  await useFixture(page);
  // Today in Zentralschweiz: none (Ska Fiesta is in 10 days).
  await page.goto("/#wann=today&wo=zentral");
  const status = page.locator("#status");
  await expect(status.locator(".big")).toHaveText("Nichts gefunden für Heute · Zentralschweiz");
  await expect(resultLine(page)).toHaveCount(0);
  await expect(status.locator("#reset")).toHaveText("Filter zurücksetzen");
  // The next show respects Wo (A12): Ska Fiesta in Luzern, not Dub Station in Zürich.
  const next = status.locator(".empty-next");
  await expect(next).toContainText("Nächste Show:");
  await expect(next).toContainText("Ska Fiesta");
  await expect(next).toContainText("in Luzern");
  await next.getByRole("button", { name: "Ska Fiesta" }).click();
  await expect(page.locator("dialog.sheet-show")).toBeVisible();
  await expect(page.locator("dialog.sheet-show .sheet-title")).toHaveText("Ska Fiesta");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet-show")).toBeHidden();
  await status.locator("#reset").click();
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming);
  await expect(page.locator("#toggle-when")).toBeFocused();

  // A search alone: «Suche löschen», and the focus goes to «Suche».
  await search(page, "xyzzy");
  await expect(status.locator(".big")).toHaveText("Nichts gefunden für «xyzzy»");
  await expect(status.locator(".empty-next")).toHaveCount(0); // nothing matches the search at all
  await expect(status.locator("#reset")).toHaveText("Suche löschen");
  await status.locator("#reset").click();
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming);
  await expect(page.locator("#search-open")).toBeFocused();
  await expect(page).not.toHaveURL(/#./);

  // Was and a search together: the next show is inside both.
  await page.goto("/#q=next&wann=today&stil=ska");
  await expect(status.locator(".big")).toHaveText("Nichts gefunden für «next» · Heute · Ska");
  await expect(status.locator(".empty-next")).toContainText("Next Month Ska");
  await expect(status.locator("#reset")).toHaveText("Filter zurücksetzen");
});

// PLAN §6: every old link part is read into the new shape once and written back with replaceState.
test("old links are rewritten: g=, f=, canton lists, wann=7 / tomorrow / month lists, r=, past=, view=list", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  const tomorrow = iso(plusDays(1));
  const next = iso(nextMonth(1)).slice(0, 7);
  const [y, m] = [TODAY.getFullYear(), TODAY.getMonth() + 1];
  const cases = [
    ["#g=reggae", "#stil=reggae"],
    ["#g=roots", "#stil=reggae"],
    ["#g=dancehall", "#stil=reggae"],
    ["#g=nyabinghi", "#stil=reggae"],
    ["#g=dub", "#stil=dub"],
    ["#g=soundsystem", "#art=soundsystem"],
    ["#g=ska", "#stil=ska"],
    ["#g=rocksteady", "#stil=ska"],
    ["#g=ska-punk", "#stil=ska"],
    ["#g=festival", "#art=festival"],
    ["#f=festival", "#art=festival"],
    ["#wo=ZH", "#wo=zuerich"],
    ["#wo=GE,VD", "#wo=romandie"],
    ["#wo=BE,SO", "#wo=bern"],
    ["#wo=ZH,BE", ""],
    ["#wann=today", "#wann=today"],
    ["#wann=weekend", "#wann=weekend"],
    ["#wann=7", "#wann=30"],
    ["#wann=tomorrow", `#wann=${tomorrow}`],
    [`#wann=${y}-${m},${next}`, `#wann=${iso(TODAY).slice(0, 7)}`],
    [`#wann=${y - 1}-1,${next}`, `#wann=${next}`],
    ["#r=25", ""],
    ["#past=1", ""],
    ["#view=list", ""],
    ["#view=calendar", "#view=calendar"],
    ["#g=roots&wo=GE,VD&wann=7&past=1&r=10&view=map", "#wann=30&wo=romandie&stil=reggae&view=map"],
  ];
  for (const [from, to] of cases) {
    await page.goto("about:blank"); // a real load each time, not a fragment change
    await page.goto(`/${from}`);
    await expect(page.locator("#toggle-where")).toBeVisible(); // (Kalender hides «Wann», S10)
    await expect.poll(() => page.evaluate(() => location.hash), from).toBe(to);
  }
  // wann=7 lands on «Nächste 30 Tage» (A11).
  await page.goto("/#wann=7");
  await expect(page.locator("#toggle-when .fl-val")).toHaveText("30 Tage");
});

test("filters are written to the hash and restored after a reload", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  await pickWo(page, "zuerich");
  await pickWas(page, { stil: "ska" });
  await pickWann(page, "30");
  await expect(page).toHaveURL(/#wann=30&wo=zuerich&stil=ska$/);
  await search(page, "rock");
  await expect(page).toHaveURL(/#q=rock&wann=30&wo=zuerich&stil=ska$/);
  await expect(page.locator("#share-filters")).toHaveCount(0); // no «Link zu dieser Auswahl»
  const n = upcoming.filter(
    (s) => s.canton === "ZH" && s.title.startsWith("Rock") && s.date <= iso(IN30),
  ).length;
  await expect(rows(page)).toHaveCount(n);

  await page.reload();
  await expect(page.locator("#search-open .fl-val")).toHaveText("«rock»");
  await expect(page.locator("#toggle-when .fl-val")).toHaveText("30 Tage");
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Zürich");
  await expect(page.locator("#toggle-what .fl-val")).toHaveText("Ska");
  await expect(rows(page)).toHaveCount(n);
});

test("a filter link opens filtered; a show link opens its sheet and the filters stay", async ({ page }) => {
  await useFixture(page);
  await page.goto("/#wo=bern&stil=reggae");
  await expect(rows(page)).toHaveCount(2); // Roots Night + Next Month Reggae
  await expect(results(page)).toHaveText("2 Shows · Bern & Solothurn · Reggae");
  await expect(page.locator("#share-filters")).toHaveCount(0); // the hash is invisible plumbing

  // A show link arriving on the open page opens its sheet; the address goes back to the filter state at once
  // (the hash is plumbing) and the filters stay.
  const id = await rows(page).first().getAttribute("data-id");
  await page.evaluate((h) => (location.hash = h), shortId(id));
  await expect(page.locator("dialog.sheet-show")).toBeVisible();
  await expect(page).toHaveURL(/#wo=bern&stil=reggae$/);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet-show")).toBeHidden();
  await expect(rows(page)).toHaveCount(2);
  await pickWas(page, { stil: "" });
  await expect(page).toHaveURL(/#wo=bern$/);
});

test("a tab keeps the filters in the hash, Liste removes #view=, and a reload keeps both", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  await tab(page, "calendar").click();
  await expect(page).toHaveURL(/#view=calendar$/);
  await pickWas(page, { stil: "ska" });
  await expect(page).toHaveURL(/#stil=ska&view=calendar$/); // a filter keeps the view in the hash
  await page.reload();
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(tab(page, "calendar")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#toggle-what .fl-val")).toHaveText("Ska");
  await tab(page, "list").click();
  await expect(page).toHaveURL(/#stil=ska$/);
  await expect(rows(page)).toHaveCount(FIXTURE.ska);
});

test("a filter link arriving on the open page is applied, and the plain address starts afresh", async ({
  page,
}) => {
  await useFixture(page);
  await page.goto("/#stil=reggae&wo=zuerich");
  await expect(rows(page)).toHaveCount(1); // Rocksteady Social
  // A bookmark tapped in this tab: a fragment navigation.
  await page.evaluate(() => {
    location.hash = "#stil=ska";
  });
  await expect(page).toHaveURL(/#stil=ska$/); // not written back to the old filters
  await expect(rows(page)).toHaveCount(FIXTURE.ska);
  await expect(page.locator("#toggle-where")).not.toHaveClass(/\bon\b/); // the region went with the old hash
  // An old link arriving this way is rewritten too.
  await page.evaluate(() => {
    location.hash = "#g=dub";
  });
  await expect(page).toHaveURL(/#stil=dub$/);
  await expect(rows(page)).toHaveCount(FIXTURE.perStyle.dub);
  // The plain address (an empty fragment) resets the filters like a fresh load.
  await page.evaluate(() => {
    location.hash = "";
  });
  await expect(page).not.toHaveURL(/#./);
  await expect(rows(page)).toHaveCount(FIXTURE.upcoming);
  // A view in the arriving hash is applied too.
  await page.evaluate(() => {
    location.hash = "#view=calendar";
  });
  await expect(page.locator("#calendar .cal-grid")).toBeVisible();
  await expect(page).toHaveURL(/#view=calendar$/);
});

// A10: at 360 px with every control set – in German, French and English – the line never overflows; the
// values ellipsize inside their controls, all on one line. At 200 % text (the iPhone SE project) the line
// wraps instead, still without sideways scrolling.
for (const lang of ["de", "fr", "en"]) {
  test(`360 px, every control set (${lang}): no overflow, the values ellipsize`, async ({
    page,
    textScale,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await useFixture(page);
    await page.goto(`/?lang=${lang}#q=rocksteady&wann=weekend&wo=bern&art=soundsystem&stil=reggae`);
    await expect(page.locator("#toggle-what")).toHaveClass(/\bon\b/);
    const m = await page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect();
      const line = document.querySelector(".fl-controls");
      const ctrls = [...line.querySelectorAll(".fl-btn, .fl-clear")].map((el) => {
        const b = box(el);
        const val = el.querySelector(".fl-val");
        return {
          id: el.id || el.className,
          left: b.left,
          right: b.right,
          mid: b.top + b.height / 2,
          ellipsis: val ? getComputedStyle(val).textOverflow : "",
          cut: val ? val.scrollWidth > val.clientWidth : false,
        };
      });
      return { scroll: document.documentElement.scrollWidth, width: innerWidth, line: box(line), ctrls };
    });
    expect(m.scroll, "no horizontal scroll").toBeLessThanOrEqual(m.width);
    for (const c of m.ctrls) {
      expect(c.left, c.id).toBeGreaterThanOrEqual(0);
      expect(c.right, c.id).toBeLessThanOrEqual(m.width);
      if (c.ellipsis) expect(c.ellipsis, c.id).toBe("ellipsis");
    }
    if (textScale > 1) return;
    // One line: every control on the same row (their centres within a few px: «Suche» is 44 px, the rest 40).
    const mids = m.ctrls.map((c) => c.mid);
    expect(Math.max(...mids) - Math.min(...mids)).toBeLessThan(4);
    // «Bern & Solothurn» / «Berne & Soleure» does not fit next to the others: it is cut with «…».
    expect(m.ctrls.some((c) => c.cut)).toBe(true);
  });
}
