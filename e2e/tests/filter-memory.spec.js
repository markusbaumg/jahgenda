// The filters a page starts with (owner, 2026-12-01): a first visit shows Konzert + Festival – Soundsystem &
// DJ and Party a tap away, offered where the list ends and in the empty state –, and Wo and Was are
// remembered (jahStore «filters», public/store.js) while Suche and Wann are not. Remembered only when the
// visitor changes Wo or Was; a filter link shows the sender's view without touching the memory; no filter in
// the hash is the memory, else the defaults; «Zurücksetzen» is the defaults again, the memory gone. The hash
// always names the Art (art=concert,festival, art=all), and an old link without art= is every type.
const {
  test,
  expect,
  TODAY,
  iso,
  FIXTURE,
  useFixture,
  openList,
  fixtureShows,
  oneOfEachType,
  inArt,
  DEFAULT_HASH,
  rememberFilters,
  remembered,
  watchErrors,
  results,
  resultLine,
  openFilter,
  filterClosed,
  pickWann,
  pickWo,
  pickWas,
  search,
  tab,
  scrollToEnd,
} = require("./helpers");

const rows = (page) => page.locator("#list .show");
const what = (page) => page.locator("#toggle-what");
const hidden = (page, where) => page.locator(`${where} [data-hidden-types]`);
const hashIs = (hash) => new RegExp(`/${hash.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
// A fresh load of this address (not a hash change on the open page).
async function fresh(page, address = "/") {
  await page.goto("about:blank");
  await page.goto(address);
  await expect(page.locator("#list .show, #status .big, #calendar .cal-grid").first()).toBeVisible();
}
const upcoming = (shows) => shows.filter((s) => s.date >= iso(TODAY));
const dub = fixtureShows().find((s) => s.title === "Dub Station");

test("a first visit: Konzert + Festival, named on the control, in the result line and in the address", async ({
  page,
}) => {
  await useFixture(page);
  await openList(page);
  await expect(rows(page)).toHaveCount(FIXTURE.byDefault);
  await expect(page.locator(`#list .show[data-id="${dub.id}"]`)).toHaveCount(0); // the soundsystem night
  await expect(what(page)).toHaveClass(/\bon\b/);
  await expect(what(page).locator(".fl-val")).toHaveText("Konzert · Festival");
  await expect(what(page)).toHaveAccessibleName("Was: Konzert · Festival");
  await expect(resultLine(page)).toHaveText(`${FIXTURE.byDefault} Shows · Konzert · Festival`);
  await expect(resultLine(page).locator("[data-reset]")).toHaveCount(0); // nothing to reset
  await expect(page).toHaveURL(hashIs(DEFAULT_HASH));
  // Looking is not choosing: nothing is remembered.
  expect(await remembered(page)).toBeNull();
  // Wo and Stil start at «all».
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Wo");
  const sheet = await openFilter(page, "what");
  await expect(sheet.locator('[data-was="stil"][aria-pressed="true"]')).toHaveAttribute("data-value", "");
});

test("what the Art leaves out is offered at the list end and in the empty state; «Zeigen» shows it", async ({
  page,
}) => {
  const extra = Object.values(oneOfEachType());
  await useFixture(page, { extra });
  await openList(page);
  const all = upcoming([...fixtureShows(), ...extra]);
  const left = all.filter((s) => !inArt()(s));
  expect(left.length).toBe(3); // two soundsystem nights and a party
  await expect(rows(page)).toHaveCount(all.length - left.length);
  // The list end: how many, which types, and the one button.
  const end = hidden(page, "#foot");
  await expect(end).toHaveText("3 weitere Shows: Soundsystem & DJ, Party · Zeigen");
  await expect(end.getByRole("button")).toHaveAccessibleName("Zeigen: Soundsystem & DJ, Party");
  // Only what the Art alone hides: in Zentralschweiz no soundsystem night or party is left out.
  await pickWo(page, "zentral");
  await expect(end).toHaveCount(0);
  await pickWo(page, "");
  await expect(end).toHaveText("3 weitere Shows: Soundsystem & DJ, Party · Zeigen");

  // The empty state: a search that finds only a hidden type says so, singular, with the same button.
  await search(page, "Dub Station");
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator("#status .big")).toHaveText(
    "Nichts gefunden für «Dub Station» · Konzert · Festival",
  );
  const offer = hidden(page, "#status");
  await expect(offer).toHaveText("1 weitere Show: Soundsystem & DJ · Zeigen");
  await offer.getByRole("button", { name: "Zeigen: Soundsystem & DJ" }).click();
  // «Zeigen» is «Alle» in Was: every type, the search kept, the focus on «Was», remembered.
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Dub Station");
  await expect(what(page)).toBeFocused();
  await expect(what(page)).not.toHaveClass(/\bon\b/);
  await expect(what(page)).toHaveAccessibleName("Was");
  await expect(page).toHaveURL(/#q=Dub\+Station&art=all$/);
  expect(await remembered(page)).toEqual({ v: 1, wo: "", art: [], stil: "" });
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(rows(page)).toHaveCount(all.length);
  await expect(hidden(page, "#foot")).toHaveCount(0); // nothing left out any more
});

test("Wo and Was are remembered for the next start; Suche, Wann and the tab are not", async ({
  page,
  context,
}) => {
  await useFixture(page);
  await openList(page);
  await pickWo(page, "bern");
  expect(await remembered(page)).toEqual({ v: 1, wo: "bern", art: ["concert", "festival"], stil: "" });
  await pickWas(page, { stil: "reggae" });
  const memory = { v: 1, wo: "bern", art: ["concert", "festival"], stil: "reggae" };
  expect(await remembered(page)).toEqual(memory);
  // Suche and Wann go into the address, never into the memory.
  await pickWann(page, "30");
  await search(page, "roots");
  await expect(page).toHaveURL(/#q=roots&wann=30&wo=bern&art=concert,festival&stil=reggae$/);
  expect(await remembered(page)).toEqual(memory);
  await tab(page, "calendar").click();
  await expect(page).toHaveURL(/&view=calendar$/);

  // A fresh start – the plain address, as the installed app opens it: Wo and Was are back, Suche and Wann
  // are not, and the app is on Liste.
  const expectRemembered = async (p) => {
    await expect(p.locator("#toggle-where .fl-val")).toHaveText("Bern & Solothurn");
    await expect(p.locator("#toggle-what .fl-val")).toHaveText("Konzert · Festival · Reggae");
    await expect(p.locator("#toggle-when .fl-val")).toHaveText("Wann");
    await expect(p.locator("#search-open")).toHaveAccessibleName("Suche");
    await expect(tab(p, "list")).toHaveAttribute("aria-current", "page");
    await expect(p).toHaveURL(hashIs("#wo=bern&art=concert,festival&stil=reggae"));
    await expect(p.locator("#list .show")).toHaveCount(2); // Roots Night, Next Month Reggae
    await expect(p.locator("#results")).toHaveText(
      "2 Shows · Bern & Solothurn · Konzert · Festival · Reggae · Zurücksetzen",
    );
  };
  await fresh(page);
  await expectRemembered(page);
  // A reload of that address, and a second tab: the same.
  await page.reload();
  await expectRemembered(page);
  const other = await context.newPage();
  await useFixture(other);
  await other.goto("/");
  await expectRemembered(other);
  await other.close();
});

test("a filter link shows the sender's view and leaves the memory alone; a change on it is remembered", async ({
  page,
}) => {
  const memory = { v: 1, wo: "bern", art: ["concert", "festival"], stil: "" };
  await useFixture(page);
  await rememberFilters(page, memory);
  await openList(page);
  await expect(page).toHaveURL(hashIs("#wo=bern&art=concert,festival"));
  await expect(rows(page)).toHaveCount(2);

  // Opened from a link: exactly what it names.
  await fresh(page, "/#wo=zuerich&art=soundsystem");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Dub Station");
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Zürich");
  await expect(what(page).locator(".fl-val")).toHaveText("Soundsystem & DJ");
  expect(await remembered(page)).toEqual(memory);
  // Arriving on the open page: the same.
  await page.evaluate(() => (location.hash = "#stil=ska"));
  await expect(page).toHaveURL(/#art=all&stil=ska$/);
  await expect(rows(page)).toHaveCount(FIXTURE.ska);
  expect(await remembered(page)).toEqual(memory);
  // The plain address again: the visitor's own filters.
  await fresh(page);
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Bern & Solothurn");
  await expect(rows(page)).toHaveCount(2);

  // A change of Wo or Was on top of a link's view is the visitor's choice: what is on screen is remembered.
  await fresh(page, "/#wo=zuerich&art=soundsystem");
  await pickWas(page, { stil: "dub" });
  expect(await remembered(page)).toEqual({ v: 1, wo: "zuerich", art: ["soundsystem"], stil: "dub" });
  await fresh(page);
  await expect(page).toHaveURL(hashIs("#wo=zuerich&art=soundsystem&stil=dub"));
  await expect(rows(page)).toHaveCount(1);
});

// The line shows the remembered filters from the first paint; a search typed while the shows load stays,
// and the remembered style (known only with the data) still comes in.
test("a search typed while the shows load stays, and the remembered Wo and Was come in", async ({ page }) => {
  await useFixture(page);
  await rememberFilters(page, { v: 1, wo: "bern", art: ["concert", "festival"], stil: "reggae" });
  let release;
  const gate = new Promise((r) => (release = r));
  await page.route("**/data/shows.json", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/");
  await expect(page.locator("#status .skeleton")).toBeVisible();
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Bern & Solothurn");
  await page.locator("#search-open").click();
  await page.locator("#q").fill("roots");
  await page.keyboard.press("Enter");
  release();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Roots Night");
  await expect(page.locator("#search-open")).toHaveAccessibleName("Suche: «roots»");
  await expect(what(page).locator(".fl-val")).toHaveText("Konzert · Festival · Reggae");
  await expect(page).toHaveURL(/#q=roots&wo=bern&art=concert,festival&stil=reggae$/);
});

// The Wo sheet and the Art chips already work while the shows load, before data/genres.json says which
// styles there are: a change made then is remembered with the remembered style, not without it, and the
// line names that style from the first paint.
test("a Wo or Art change while the shows load keeps the remembered style", async ({ page }) => {
  await useFixture(page);
  await rememberFilters(page, { v: 1, wo: "bern", art: [], stil: "dub" });
  let release;
  const gate = new Promise((r) => (release = r));
  await page.route("**/data/shows.json", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/");
  await expect(page.locator("#status .skeleton")).toBeVisible();
  await expect(what(page)).toHaveAccessibleName("Was: Dub");
  await pickWo(page, "zuerich");
  expect(await remembered(page)).toEqual({ v: 1, wo: "zuerich", art: [], stil: "dub" });
  const sheet = await openFilter(page, "what");
  const chip = sheet.locator('[data-was="art"][data-value="soundsystem"]');
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await sheet.locator(".was-show").click();
  await filterClosed(page, "what");
  expect(await remembered(page)).toEqual({ v: 1, wo: "zuerich", art: ["soundsystem"], stil: "dub" });
  await expect(page.locator("#status .skeleton")).toBeVisible(); // all of it while the shows were loading
  release();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Dub Station");
  await expect(what(page)).toHaveAccessibleName("Was: Soundsystem & DJ · Dub");
  await expect(page).toHaveURL(hashIs("#wo=zuerich&art=soundsystem&stil=dub"));
  expect(await remembered(page)).toEqual({ v: 1, wo: "zuerich", art: ["soundsystem"], stil: "dub" });
});

test("Zurücksetzen: the defaults, Suche and Wann cleared, the memory gone", async ({ page }) => {
  await useFixture(page);
  await rememberFilters(page, { v: 1, wo: "zuerich", art: [], stil: "ska" });
  await openList(page);
  await expect(page).toHaveURL(hashIs("#wo=zuerich&art=all&stil=ska"));
  await expect(rows(page)).toHaveCount(2); // Rocksteady Social, Next Month Ska
  await expect(what(page)).toHaveAccessibleName("Was: Ska");
  await pickWann(page, "30");
  await search(page, "rock");
  await resultLine(page).getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(rows(page)).toHaveCount(FIXTURE.byDefault);
  await expect(page).toHaveURL(hashIs(DEFAULT_HASH));
  await expect(results(page)).toHaveText(`${FIXTURE.byDefault} Shows, Filter zurückgesetzt`);
  await expect(page.locator("#toggle-when .fl-val")).toHaveText("Wann");
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Wo");
  await expect(what(page).locator(".fl-val")).toHaveText("Konzert · Festival");
  await expect(page.locator("#search-open")).toHaveAccessibleName("Suche");
  expect(await remembered(page)).toBeNull();
  await fresh(page);
  await expect(rows(page)).toHaveCount(FIXTURE.byDefault);
  await expect(page).toHaveURL(hashIs(DEFAULT_HASH));
});

test("old links keep their meaning: a single art= is that type, a link without art= every type", async ({
  page,
}) => {
  const extra = Object.values(oneOfEachType());
  await useFixture(page, { extra });
  await openList(page);
  const all = upcoming([...fixtureShows(), ...extra]);
  await expect(rows(page)).toHaveCount(all.filter(inArt()).length);
  // art=concert, as the single-choice chips wrote it: the concerts.
  await fresh(page, "/#art=concert");
  await expect(rows(page)).toHaveCount(all.filter(inArt(["concert"])).length);
  await expect(what(page).locator(".fl-val")).toHaveText("Konzert");
  await expect(page).toHaveURL(hashIs("#art=concert"));
  // wo=bern alone: every type in Bern, the soundsystem night too, and the address now names it.
  await fresh(page, "/#wo=bern");
  const bern = all.filter((s) => s.city === "Bern");
  expect(bern.filter(inArt()).length).toBeLessThan(bern.length);
  await expect(rows(page)).toHaveCount(bern.length);
  await expect(page.locator("#list .show", { hasText: "King Shiloh Sound System" })).toHaveCount(1);
  await expect(what(page)).not.toHaveClass(/\bon\b/);
  await expect(page).toHaveURL(hashIs("#wo=bern&art=all"));
  await expect(hidden(page, "#foot")).toHaveCount(0);
  // No link read wrote the memory: the plain address is the defaults.
  expect(await remembered(page)).toBeNull();
  await fresh(page);
  await expect(rows(page)).toHaveCount(all.filter(inArt()).length);
});

test("junk in the memory reads as nothing remembered: the defaults, no error; what is known is kept", async ({
  page,
  baseURL,
}) => {
  await useFixture(page);
  const errors = watchErrors(page, baseURL);
  await openList(page);
  const store = (raw) => page.evaluate((r) => localStorage.setItem("jahgenda.filters", r), raw);
  for (const raw of [
    "not json",
    "null",
    "42",
    '"bern"',
    "[]",
    '{"wo":"bern"}', // no version
    '{"v":2,"wo":"bern","art":[],"stil":""}', // a version this build does not know
    '{"v":1,"wo":"atlantis","art":"concert","stil":"polka"}',
    '{"v":1,"art":["polka"]}',
  ]) {
    await store(raw);
    await fresh(page);
    await expect(rows(page), raw).toHaveCount(FIXTURE.byDefault);
    await expect(page.locator("#toggle-where .fl-val"), raw).toHaveText("Wo");
    await expect(what(page).locator(".fl-val"), raw).toHaveText("Konzert · Festival");
    await expect(page, raw).toHaveURL(hashIs(DEFAULT_HASH));
  }
  // Partly known: the region and the style stay, the unknown type goes.
  await store('{"v":1,"wo":"bern","art":["polka","concert"],"stil":"reggae","extra":1}');
  await fresh(page);
  await expect(page).toHaveURL(hashIs("#wo=bern&art=concert&stil=reggae"));
  await expect(rows(page)).toHaveCount(2);
  // The next change writes a clean memory.
  await pickWo(page, "zuerich");
  expect(await remembered(page)).toEqual({ v: 1, wo: "zuerich", art: ["concert"], stil: "reggae" });
  expect(errors).toEqual([]);
});

// Kalender and Karte take the same filters: the first visit's Art there too, and «Alle» brings the rest.
test("Kalender and Karte follow the Art", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  await tab(page, "calendar").click();
  await expect(page).toHaveURL(hashIs(`${DEFAULT_HASH}&view=calendar`));
  await expect(page.locator("#results")).toHaveText(`${FIXTURE.byDefault} Shows · Konzert · Festival`);
  // The soundsystem night's month: no dot on its day, no row.
  if (dub.date.slice(0, 7) !== iso(TODAY).slice(0, 7)) await page.locator('#calendar [data-cal="1"]').click();
  const month = page.locator(`#calendar .cal-month[data-month="${dub.date.slice(0, 7)}"]`);
  await expect(month).not.toHaveAttribute("inert");
  await expect(month.locator(`[data-day="${dub.date}"]`)).not.toHaveClass(/\bhas\b/);
  await expect(page.locator(`#calendar .show[data-id="${dub.id}"]`)).toHaveCount(0);
  await pickWas(page, { art: "" });
  await expect(month.locator(`[data-day="${dub.date}"]`)).toHaveClass(/\bhas\b/);
  await expect(page.locator(`#calendar .show[data-id="${dub.id}"]`)).toHaveCount(1);
  await expect(page.locator("#results")).toHaveCount(0); // every type, nothing filtered

  // Karte: Rote Fabrik has the soundsystem night and a concert. (Leaflet comes from the net.)
  await pickWas(page, { art: ["concert", "festival"] });
  await page.evaluate(() => location.replace("#q=Rote&art=concert,festival&view=map"));
  await page.reload();
  await expect(page.locator("#map.leaflet-container")).toBeVisible({ timeout: 20_000 });
  const pin = page.locator('#map .pin-icon[aria-label^="Rote Fabrik"]');
  await expect(pin).toHaveAccessibleName("Rote Fabrik, Zürich: 1 Show anzeigen");
  await pickWas(page, { art: "" });
  await expect(pin).toHaveAccessibleName("Rote Fabrik, Zürich: 2 Shows anzeigen");
});

for (const [lang, words] of [
  [
    "fr",
    {
      was: "Concert · Festival",
      line: "1 autre concert : Sound system & DJ · Afficher",
      button: "Afficher : Sound system & DJ",
      off: "Quoi",
    },
  ],
  [
    "en",
    {
      was: "Concert · Festival",
      line: "1 more show: Sound system & DJ · Show them",
      button: "Show them: Sound system & DJ",
      off: "What",
    },
  ],
]) {
  test(`the defaults and the offer in ${lang}`, async ({ page }) => {
    await useFixture(page);
    await page.addInitScript((l) => localStorage.setItem("jahgenda.lang", JSON.stringify(l)), lang);
    await openList(page);
    await expect(what(page).locator(".fl-val")).toHaveText(words.was);
    const end = hidden(page, "#foot");
    await expect(end).toHaveText(words.line);
    // Where a visitor meets it: at the end of the list, above the tab bar.
    await scrollToEnd(page);
    await end.getByRole("button", { name: words.button }).click();
    await expect(rows(page)).toHaveCount(FIXTURE.upcoming);
    await expect(what(page).locator(".fl-val")).toHaveText(words.off);
  });
}
