// Languages (story #48): German by default, French / English from the browser on the first visit, the
// DE · FR · EN switch in the Info sheet (remembered in jahStore «lang»), <html lang> and the hreflang
// alternates, no raw message key on screen in any language, and the tab labels and the header row on a
// 360 px phone (S7).
const fs = require("fs");
const path = require("path");
const {
  test,
  expect,
  FIXTURE,
  iso,
  useFixture,
  openList,
  watchErrors,
  tab,
  openInfo,
  openShow,
  plusDays,
  show,
  openFilter,
  search,
  textAt100,
} = require("./helpers");

// Every key of the German table (the source of truth for fr / en), read from the file itself.
const DE_KEYS = (() => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/i18n/de.js"), "utf8");
  return [...src.matchAll(/^\s+"?([\w.]+)"?:/gm)].map((m) => m[1]).filter((k) => k.includes("."));
})();

// No dead message keys (S11): every key of de.js, fr.js and en.js is one the page asks for – named as a
// string in src/, vite.config.js or index.html (comments do not count), or one of a family the code builds
// from a template (`tab.${name}`, `wo.${slug}`, `region.${code}` …). A key nothing asks for is text no one
// reads; fr / en carry only de's keys plus the canton names (tests/i18n.test.mjs).
test("no dead message keys: every key of the three tables is used by the page", () => {
  const ROOT = path.join(__dirname, "../..");
  const TABLES = ["de", "fr", "en"].map((l) => path.join(ROOT, "src", "i18n", `${l}.js`));
  const files = [path.join(ROOT, "vite.config.js"), path.join(ROOT, "index.html")];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|svelte)$/.test(e.name) && !TABLES.includes(p)) files.push(p);
    }
  };
  walk(path.join(ROOT, "src"));
  const code = files
    .map((f) => fs.readFileSync(f, "utf8"))
    .map((s) =>
      s
        .replace(/(^|\s)\/\*[\s\S]*?\*\//g, "$1") // a block comment, not the /* of a glob ("assets/*.css")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1"),
    )
    .join("\n");
  const families = [...new Set([...code.matchAll(/`([\w.]+\.)\$\{/g)].map((m) => m[1]))];
  expect(families.length, "the template families found").toBeGreaterThan(0);
  const named = (key) => ['"', "'", "`"].some((q) => code.includes(`${q}${key}${q}`));
  for (const file of TABLES) {
    // The table's own keys: its top-level entries (two spaces in, as prettier writes them).
    const keys = [...fs.readFileSync(file, "utf8").matchAll(/^ {2}"?([\w.]+)"?:/gm)].map((m) => m[1]);
    expect(keys.length, path.basename(file)).toBeGreaterThan(100);
    const dead = keys.filter((k) => !named(k) && !families.some((f) => k.startsWith(f)));
    expect(dead, `${path.basename(file)}: keys no code asks for`).toEqual([]);
  }
});

// A key as a word of its own («row.link»), not inside a URL or file name.
const KEY_RES = DE_KEYS.map((k) => new RegExp(`(^|[^\\w.])${k.replace(/\./g, "\\.")}($|[^\\w.])`));

// The filter line's words (PLAN §5.7): «Suche · Wann · Wo · Was» – a first visit's Was shows its Art
// (Konzert + Festival, 2026-12-01).
const lineWords = (page) => page.locator("#filters .fl-controls").locator(".fl-word, .fl-val");
const toolbarWords = (page) => [page.locator("#toggle-where .fl-val"), page.locator("#toggle-when .fl-val")];

// Every text a visitor reads or hears: text nodes, titles, aria-labels, placeholders, alt texts.
async function visibleStrings(page) {
  return page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.parentElement.closest("script, style")) continue;
      const t = n.textContent.trim();
      if (t) out.push(t);
    }
    for (const el of document.querySelectorAll("[title], [aria-label], [placeholder], [alt]"))
      for (const a of ["title", "aria-label", "placeholder", "alt"]) {
        const v = el.getAttribute(a);
        if (v) out.push(v);
      }
    out.push(document.title);
    return out;
  });
}

async function expectNoRawKeys(page) {
  const strings = await visibleStrings(page);
  const raw = strings.filter((s) => KEY_RES.some((re) => re.test(s)));
  expect(raw, "message keys rendered instead of text").toEqual([]);
}

test.describe("first visit", () => {
  test.beforeEach(async ({ page }) => {
    await useFixture(page);
  });

  test("German by default (de-CH browser): lang, toolbar, switch", async ({ page }) => {
    await openList(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
    const [wo, wann] = toolbarWords(page);
    await expect(wo).toHaveText("Wo");
    await expect(wann).toHaveText("Wann");
    await expect(lineWords(page)).toHaveText(["Suche", "Wann", "Wo", "Konzert · Festival"]);
    await expect(page.locator('.lang-switch [data-lang="de"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#about-title .sr")).toHaveText("Über Jahgenda");
    await expect(page.locator("#tabbar button")).toHaveText(["Liste", "Karte", "Kalender", "Mein Plan"]);
    await expect(page).toHaveTitle("Jahgenda · Reggae-Shows in der Schweiz");
  });

  test.describe("a French browser", () => {
    test.use({ locale: "fr-CH" });
    test("gets French", async ({ page }) => {
      await openList(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "fr-CH");
      const [wo, wann] = toolbarWords(page);
      await expect(wo).toHaveText("Où");
      await expect(wann).toHaveText("Quand");
      await expect(lineWords(page)).toHaveText(["Chercher", "Quand", "Où", "Concert · Festival"]);
      await expect(page.locator("#q")).toHaveAttribute("placeholder", "Groupe, club, lieu …");
      await expect(page.locator("#results-live")).toHaveText(
        `${FIXTURE.byDefault} concerts · Concert · Festival`,
      );
      await expect(page.locator("#tabbar button")).toHaveText([
        "Liste",
        "Carte",
        "Calendrier",
        "Mon programme",
      ]);
      await expect(page.locator("header .info-pill")).toHaveText(/Infos$/);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        "Les prochains concerts reggae, dub et ska en Suisse.",
      );
      // The tagline is one of the French lines.
      const lines = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/slogans.json"), "utf8")).fr;
      expect(lines).toContain(await page.locator("#tagline").textContent());
      // Plan S2: the stamp in plain words and «Ce week-end».
      await expect(page.locator("#updated")).toHaveText(/^Mis à jour aujourd[’']hui à \d{2}:\d{2}$/);
      const when = await openFilter(page, "when");
      await expect(when.locator(".sheet-title")).toHaveText("Quand ?");
      await expect(when.locator('[data-wann="weekend"] .opt-label')).toHaveText(/^Ce week-end · /);
      await expect(when.locator('[data-wann="30"] .opt-label')).toHaveText(/^30 prochains jours · jusqu'au /);
      await when.locator('[data-wann="weekend"]').click();
      await expect(page.locator("#toggle-when")).toHaveAccessibleName("Quand : Week-end");
    });

    test("keeps German once the visitor chose it", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("jahgenda.lang", JSON.stringify("de")));
      await openList(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
      await expect(toolbarWords(page)[0]).toHaveText("Wo");
    });
  });

  test.describe("an English browser", () => {
    test.use({ locale: "en-GB" });
    test("gets English", async ({ page }) => {
      await openList(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
      const [wo, wann] = toolbarWords(page);
      await expect(wo).toHaveText("Where");
      await expect(wann).toHaveText("When");
      await expect(lineWords(page)).toHaveText(["Search", "When", "Where", "Concert · Festival"]);
      await expect(page).toHaveTitle("Jahgenda · Reggae shows in Switzerland");
      await expect(page.locator("#tabbar button")).toHaveText(["List", "Map", "Calendar", "My plan"]);
      // Plan S2: the stamp in plain words and «This weekend».
      await expect(page.locator("#updated")).toHaveText(/^Updated today at \d{2}:\d{2}$/);
      const when = await openFilter(page, "when");
      await expect(when.locator('[data-wann="weekend"] .opt-label')).toHaveText(/^This weekend · /);
      await page.keyboard.press("Escape");
      const where = await openFilter(page, "where");
      await expect(where.locator('[data-wo="romandie"] .opt-label')).toHaveText(/^Romandy/);
    });
  });

  // A16: the first of the browser's languages the page speaks wins, not just the first one.
  test.describe("an Italian browser", () => {
    test.use({ locale: "it-CH" });
    const languages = (page, list) =>
      page.addInitScript((l) => {
        Object.defineProperty(Navigator.prototype, "languages", { configurable: true, get: () => l });
      }, list);

    test("with English second gets English", async ({ page }) => {
      await languages(page, ["it-CH", "it", "en-GB"]);
      await openList(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
      await expect(toolbarWords(page)[0]).toHaveText("Where");
    });

    test("with no language the page speaks gets German", async ({ page }) => {
      await languages(page, ["it-CH", "it"]);
      await openList(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "de-CH");
      await expect(toolbarWords(page)[0]).toHaveText("Wo");
    });
  });
});

test("the switch changes toolbar, empty state and About, and survives a reload", async ({
  page,
  baseURL,
}) => {
  await useFixture(page);
  const errors = watchErrors(page, baseURL);
  await openList(page);
  const info = await openInfo(page);
  await info.locator('.lang-switch [data-lang="fr"]').click();
  await expect(info.locator('.lang-switch [data-lang="fr"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr-CH");
  // The sheet stays open and speaks French at once.
  await expect(info.locator(".info-contact")).toContainText("Un concert manque ou est faux");
  await expect(toolbarWords(page)[0]).toHaveText("Où");
  await expect(page.locator("#about-title .sr")).toHaveText("À propos de Jahgenda");
  await expect(page.locator("#results-live")).toHaveText(
    `${FIXTURE.byDefault} concerts · Concert · Festival`,
  );
  await expect(tab(page, "plan")).toHaveText("Mon programme");
  await info.locator(".sheet-close").click();
  await expect(info).toBeHidden();

  // The empty state speaks French too (and its button for a search alone).
  await search(page, "zzzz");
  await expect(page.locator("#status .big")).toHaveText("Rien trouvé pour « zzzz » · Concert · Festival");
  await expect(page.locator("#status #reset")).toHaveText("Effacer la recherche");
  await page.locator("#status #reset").click();
  await expect(page.locator("#list .show").first()).toBeVisible();

  // Remembered: a reload (with the browser still saying de-CH) stays French; the URL has no language.
  expect(new URL(page.url()).search).toBe("");
  await page.reload();
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr-CH");
  await expect(page.locator("#about-title .sr")).toHaveText("À propos de Jahgenda");
  expect(await page.evaluate(() => localStorage.getItem("jahgenda.lang"))).toBe('"fr"');

  // And back to English, then German: the words follow at once.
  await openInfo(page);
  await info.locator('.lang-switch [data-lang="en"]').click();
  await expect(toolbarWords(page)[1]).toHaveText("When");
  await info.locator('.lang-switch [data-lang="de"]').click();
  await expect(toolbarWords(page)[1]).toHaveText("Wann");
  await expect(page.locator("#about-title .sr")).toHaveText("Über Jahgenda");
  expect(errors).toEqual([]);
});

test("hreflang alternates, ?lang= and the canonical", async ({ page }) => {
  await useFixture(page);
  await openList(page);
  const alt = page.locator('link[rel="alternate"][hreflang]');
  await expect(alt).toHaveCount(4);
  const langs = await alt.evaluateAll((els) => els.map((e) => `${e.hreflang} ${e.getAttribute("href")}`));
  expect(langs).toEqual([
    "de https://jahgenda.ch/",
    "fr https://jahgenda.ch/?lang=fr",
    "en https://jahgenda.ch/?lang=en",
    "x-default https://jahgenda.ch/",
  ]);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://jahgenda.ch/");

  // ?lang=en (an hreflang alternate) wins over the de-CH browser; the hash scheme is the same (a link
  // without art= is every type, and comes back naming it).
  await page.goto("/?lang=en#wo=zuerich");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://jahgenda.ch/?lang=en");
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.perRegion.zuerich);
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Zurich");
  await expect(page.locator("#results")).toHaveText("3 shows · Zurich · Reset");
  // A tap on the switch drops the ?lang= that would override it on the next load.
  const info = await openInfo(page);
  await info.locator('.lang-switch [data-lang="fr"]').click();
  expect(new URL(page.url()).search).toBe("");
  expect(new URL(page.url()).hash).toBe("#wo=zuerich&art=all");
});

for (const lang of ["de", "fr", "en"]) {
  test(`no untranslated keys on screen (${lang})`, async ({ page }) => {
    await useFixture(page);
    await page.addInitScript((l) => localStorage.setItem("jahgenda.lang", JSON.stringify(l)), lang);
    await openList(page);
    await expectNoRawKeys(page);
    // The three sheets, a set control and the result line, the empty state, the calendar and Mein Plan.
    const where = await openFilter(page, "where");
    await expectNoRawKeys(page);
    await where.locator('[data-wo="zuerich"]').click();
    await expect(page.locator("#results")).toBeVisible();
    await openFilter(page, "when");
    await expectNoRawKeys(page);
    await page.keyboard.press("Escape");
    await openFilter(page, "what");
    await expectNoRawKeys(page);
    await page.keyboard.press("Escape");
    await expectNoRawKeys(page);
    await search(page, "zzzz");
    await expect(page.locator("#status .big")).toBeVisible();
    await expectNoRawKeys(page);
    await page.locator("#status #reset").click();
    await tab(page, "calendar").click();
    await expect(page.locator("#calendar .cal-grid")).toBeVisible();
    await expectNoRawKeys(page);
    await tab(page, "list").click();
    // Mein Plan empty; the show sheet with the first-plan toast; Mein Plan with a card; the Info sheet.
    await tab(page, "plan").click();
    await expect(page.locator(".plan-empty .big")).toBeVisible();
    await expectNoRawKeys(page);
    await tab(page, "list").click();
    const sheet = await openShow(page, 0);
    await sheet.locator('[data-act="plan"]').click();
    await expect(sheet.locator(".toast")).toBeVisible();
    await expectNoRawKeys(page);
    await page.keyboard.press("Escape");
    await tab(page, "plan").click();
    await expect(page.locator(".plan-card")).toHaveCount(1);
    await expectNoRawKeys(page);
    await page.locator('.plan-card [data-act="remove"]').click();
    await expect(page.locator("#undo")).toBeVisible();
    await expectNoRawKeys(page);
    await openInfo(page);
    await expectNoRawKeys(page);
  });
}

// A14: «Kalender» is only the tab – the sheet's button reads «In meinen Kalender» / «Dans mon agenda» /
// «Add to calendar», never «In Kalender»; English dates read «Fri 4 Dec», never numeric.
test("no «In Kalender» anywhere; the calendar button in all three languages; English dates are never numeric", async ({
  page,
}) => {
  const fest = {
    ...show(plusDays(20), "Lake Splash", "Dachstock", ["festival", "ska"]),
    end_date: iso(plusDays(22)),
  };
  await useFixture(page, { extra: [fest] });
  for (const [lang, word] of [
    ["de", "In meinen Kalender"],
    ["fr", "Dans mon agenda"],
    ["en", "Add to calendar"],
  ]) {
    await page.goto(`/?lang=${lang}`);
    await expect(page.locator("#list .show").first()).toBeVisible();
    const sheet = await openShow(page, 0);
    await expect(sheet.locator('[data-act="cal"]')).toHaveText(new RegExp(`^${word}`));
    const all = (await page.evaluate(() => document.body.innerText)) + (await sheet.innerText());
    expect(all).not.toMatch(/In Kalender/);
    await page.keyboard.press("Escape");
  }
  // English (the page is on en now): «Wed 14 Oct» in the strips and the sheet, «Fri 4–Sun 6 Dec» for a range.
  const day = /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2,3}$/;
  const strips = await page.locator("#list .day:not(.festival):not(.today) .strip-day").allTextContents();
  expect(strips.length).toBeGreaterThan(0);
  for (const s of strips) expect(s.trim()).toMatch(day);
  const sheet = await openShow(page, 1);
  await expect(sheet.locator(".show-when .sr")).toHaveText(
    /^([A-Z][a-z]+, )?[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2,3} · \d{2}:\d{2}( · Sound system)?$/, // Dub Station: its type (S9)
  );
  await page.keyboard.press("Escape");
  const range = await page.locator(`#list .day.festival[data-date="${fest.date}"] .strip-day`).textContent();
  expect(range).not.toMatch(/\d+\/\d+|\d+\.\d+\./);
  expect(range).toMatch(/^[A-Z][a-z]{2} \d{1,2}/);
});

// The tab labels on a 360 px phone (PLAN S7): at 100 % every label stays inside its tab on one line;
// at 200 % text a long one («Mon programme») may break between its words, never run out of its tab or
// under the next one. The bar grows with the text, the page still ends above it.
for (const lang of ["fr", "en"]) {
  test(`the tab labels fit a 360 px phone (${lang}), at 100 % and 200 % text`, async ({ page }) => {
    await useFixture(page);
    await page.addInitScript((l) => localStorage.setItem("jahgenda.lang", JSON.stringify(l)), lang);
    await page.setViewportSize({ width: 360, height: 780 });
    await openList(page);
    await textAt100(page); // the iPhone SE project starts at 200 %
    const measure = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("#tabbar button")].map((b) => {
          const label = b.querySelector(".tab-label");
          const lb = label.getBoundingClientRect();
          const bb = b.getBoundingClientRect();
          const lineH = parseFloat(getComputedStyle(label).lineHeight);
          return {
            text: label.textContent,
            inside: lb.left >= bb.left - 0.5 && lb.right <= bb.right + 0.5 && lb.bottom <= bb.bottom + 0.5,
            overflow: label.scrollWidth > label.clientWidth + 1 || b.scrollWidth > b.clientWidth + 1,
            lines: Math.round(lb.height / lineH),
          };
        }),
      );
    for (const t of await measure()) {
      expect(t.inside, `${t.text} inside its tab`).toBe(true);
      expect(t.overflow, `${t.text} overflows`).toBe(false);
      expect(t.lines, `${t.text} on one line`).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    for (const t of await measure()) {
      expect(t.inside, `${t.text} inside its tab at 200 %`).toBe(true);
      expect(t.overflow, `${t.text} overflows at 200 %`).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const bar = await page.locator("#tabbar").boundingBox();
    expect(bar.y + bar.height).toBeLessThanOrEqual(780 + 0.5);
  });
}

// The header row on small phones (PLAN §3.1 A, «Small Android 360×780: the layout is the same»): at 100 %
// text the lockup, «App» and «ⓘ Info» share one row at 360 and 375 px in every language – the pills do not
// drop under JAHGENDA and push the list 42 px down. The lockup may give way a little, not shrink to a dot.
// On every project, the small Android and WebKit too.
test.describe("the header row on a small phone", () => {
  for (const lang of ["de", "fr", "en"]) {
    test(`lockup, «App» and «ⓘ Info» share one row at 360 and 375 px (${lang})`, async ({ page }) => {
      await useFixture(page);
      await page.addInitScript((l) => localStorage.setItem("jahgenda.lang", JSON.stringify(l)), lang);
      for (const width of [360, 375]) {
        await page.setViewportSize({ width, height: 780 });
        await openList(page);
        await textAt100(page); // the iPhone SE project starts at 200 %; the row at 200 % is a11y.spec's
        // A desktop shows «App» once the browser offers install (a stand-in event); a phone always.
        await page.evaluate(() => {
          const e = new Event("beforeinstallprompt", { cancelable: true });
          e.prompt = () => Promise.resolve();
          e.userChoice = Promise.resolve({ outcome: "dismissed", platform: "web" });
          window.dispatchEvent(e);
        });
        await expect(page.locator("header .app-pill")).toBeVisible();
        const r = await page.evaluate(() => {
          const box = (sel) => document.querySelector(sel).getBoundingClientRect();
          const lockup = box(".logo-link");
          const pills = [box(".app-pill .head-pill-face"), box(".info-pill .head-pill-face")];
          const mid = (b) => b.top + b.height / 2;
          const size = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
          return {
            oneRow: pills.every((p) => mid(p) > lockup.top && mid(p) < lockup.bottom),
            inOrder: lockup.right <= pills[0].left && pills[0].right <= pills[1].left,
            right: Math.max(...pills.map((p) => p.right)),
            scale: size(".logo-link") / size(".logo"),
            rowH: box(".head-row").height,
          };
        });
        const at = `${width} px`;
        expect(r.oneRow, `${at}: «App» and «ⓘ Info» beside the lockup`).toBe(true);
        expect(r.inOrder, `${at}: lockup, «App», «ⓘ Info» from left to right`).toBe(true);
        expect(r.right, `${at}: «ⓘ Info» inside the gutter`).toBeLessThanOrEqual(width - 16 + 0.5);
        expect(r.rowH, `${at}: one row (44 px pill targets)`).toBeLessThan(60);
        expect(r.scale, `${at}: the lockup keeps at least 80 % of its size`).toBeGreaterThanOrEqual(0.8);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    });
  }
});

test("the map's «loading» corner note speaks the page language", async ({ page }) => {
  await useFixture(page);
  await page.route("**/tile.openstreetmap.org/**", () => {}); // the tiles never arrive: the note stays
  await page.addInitScript(() => localStorage.setItem("jahgenda.lang", JSON.stringify("fr")));
  await openList(page);
  await tab(page, "map").click();
  const map = page.locator("#map.tiles-pending");
  await expect(map).toBeVisible({ timeout: 20_000 });
  const note = await map.evaluate((m) => getComputedStyle(m, "::after").content);
  expect(note).toBe('"Chargement de la carte …"');
});
