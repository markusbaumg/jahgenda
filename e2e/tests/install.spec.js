// The install sheet (PLAN §5.6, stories S1, S8): on a phone it opens on its own once, on the first visit,
// at the first «＋ In meinen Plan» or when the first show sheet closes – never over the show sheet: a plan
// made there brings it once that sheet is closed – with the steps of that browser, and the «App» pill opens
// it any time; never in the installed app, never on its own on a desktop. Tagged @phone: it also runs on «Android 360» and
// «iPhone WebKit». The user agent is set per block, so every block means the same on every project.
const { test, expect } = require("@playwright/test");
const { useFixture, openList, tab, openInfo, openShow, openFilter } = require("./helpers");

const UA = {
  ios18:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  ios26:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  instagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.29.103 (iPhone15,3; iOS 18_5; de_CH; de; scale=3.00; 1290x2796; 0)",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36 Instagram 343.0.0.33.101 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 8; shiba; shiba; de_CH; 628310375)",
  crios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  desktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

const sheet = (page) => page.locator("dialog.sheet-install");
const pill = (page) => page.locator(".app-pill");
const steps = (page) => sheet(page).locator(".install-steps > li");
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("jahgenda.install") || "null"));
// The whole box inside the viewport (toBeInViewport({ ratio: 1 }) trips over WebKit's 0.9999 rounding).
async function onScreen(page, locator) {
  const box = await locator.boundingBox();
  const { width, height } = page.viewportSize();
  return Boolean(
    box &&
      box.x >= -0.5 &&
      box.y >= -0.5 &&
      box.x + box.width <= width + 0.5 &&
      box.y + box.height <= height + 0.5,
  );
}
// No timer opens the sheet: a moment longer than its delay after the plan (800 ms) shows nothing came.
const quietMoment = (page) => page.waitForTimeout(1500);

// Plan the n-th row's show: its sheet, «＋ In meinen Plan», ✕ – the moment the install sheet may come.
async function planShow(page, n = 0) {
  const show = await openShow(page, n);
  const plan = show.locator('[data-act="plan"]');
  await plan.click();
  await expect(plan).toHaveAttribute("aria-pressed", "true");
  await show.locator(".sheet-close").click();
  await expect(show).toBeHidden();
}

// What Chrome / Edge fire when the page can be installed: a stand-in whose prompt() counts its calls.
async function offerInstall(page, outcome = "accepted") {
  await page.evaluate((outcome) => {
    window.__prompted = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = () => {
      window.__prompted++;
      return Promise.resolve();
    };
    e.userChoice = Promise.resolve({ outcome, platform: "web" });
    window.dispatchEvent(e);
  }, outcome);
}

test.describe("iPhone Safari, iOS 18", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.ios18 });

  test("comes once on the first visit after the first plan; «Später» gives the toast; the pill reopens it", async ({
    page,
    isMobile,
  }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await expect(pill(page)).toBeVisible();
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden(); // nothing on load: no visit count, no timer

    await planShow(page);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator(".sheet-title")).toHaveText("Jahgenda als App aufs iPhone");
    await expect(sheet(page).locator(".install-steps")).toHaveAttribute("role", "list");
    await expect(steps(page)).toHaveCount(3);
    await expect(steps(page).nth(0)).toContainText("Tippe unten auf Teilen");
    await expect(steps(page).nth(0).locator(".install-note")).toContainText("zuerst in Safari");
    await expect(steps(page).nth(1)).toContainText("Wähle «Zum Home-Bildschirm»");
    await expect(steps(page).nth(2)).toHaveText("Tippe oben rechts auf «Hinzufügen»");
    // The icons in the steps have spoken names.
    await expect(
      steps(page)
        .nth(0)
        .getByRole("img", { name: /^Teilen-Symbol/ }),
    ).toBeVisible();
    await expect(steps(page).nth(1).getByRole("img", { name: "Symbol: Plus im Quadrat" })).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Verstanden" })).toBeVisible();
    expect(await saved(page)).toMatchObject({ auto: 1, done: false });

    await sheet(page).getByRole("button", { name: "Später" }).click();
    await expect(sheet(page)).toBeHidden();
    await expect(page.locator(".install-toast")).toHaveText("Jederzeit wieder: oben auf «App» tippen.");
    // Not twice in one visit.
    await planShow(page, 1);
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden();
    // The pill brings it back any time.
    await pill(page).click();
    await expect(sheet(page)).toBeVisible();
    await sheet(page).locator(".sheet-close").click();
    await expect(sheet(page)).toBeHidden();
    expect(await saved(page)).toMatchObject({ auto: 1, done: false });
  });

  test("on its own once more only on a visit 3 days later; «Verstanden» ends it", async ({
    page,
    isMobile,
  }) => {
    await useFixture(page, { install: true });
    await openList(page);
    const visit = async (stored) => {
      await page.evaluate((v) => localStorage.setItem("jahgenda.install", JSON.stringify(v)), stored);
      await page.reload();
      await expect(page.locator("#list .show").first()).toBeVisible();
    };
    const day = 86_400_000;
    const now = await page.evaluate(() => Date.now()); // the page's clock (helpers.js sets it to a fixed day)
    await visit({ auto: 1, last: now - day, done: false }); // the next day: no
    await planShow(page, 0);
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden();

    await visit({ auto: 1, last: now - 4 * day, done: false }); // 4 days later: once more
    await planShow(page, 1);
    await expect(sheet(page)).toBeVisible();
    await sheet(page).getByRole("button", { name: "Verstanden" }).click();
    await expect(sheet(page)).toBeHidden();
    await expect(page.locator(".install-toast")).toBeHidden(); // no «Jederzeit wieder» after «Verstanden»
    expect(await saved(page)).toMatchObject({ auto: 2, done: true });
  });

  test("old dismissals are not honoured: «install.dismissed: forever» and the sticker keys go", async ({
    page,
    isMobile,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("jahgenda.install.dismissed", JSON.stringify("forever"));
      localStorage.setItem("jahgenda.callout.install", JSON.stringify("forever"));
      localStorage.setItem("jahgenda.callout.subscribe", JSON.stringify("forever"));
      localStorage.setItem("jahgenda.visits", "7");
    });
    await useFixture(page, { install: true });
    await openList(page);
    const old = await page.evaluate(() =>
      ["install.dismissed", "callout.install", "callout.subscribe", "visits"].map((k) =>
        localStorage.getItem(`jahgenda.${k}`),
      ),
    );
    expect(old).toEqual([null, null, null, null]);
    await planShow(page);
    await expect(sheet(page)).toBeVisible();
  });

  test("a tap on the scrim closes the sheet and never reaches the page under it", async ({
    page,
    isMobile,
  }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await pill(page).click();
    await expect(sheet(page)).toBeVisible();
    // Under the scrim: the lockup, a link to the start page.
    const logo = await page.locator(".logo-link").boundingBox();
    const panel = await sheet(page).locator(".sheet-panel").boundingBox();
    const x = logo.x + logo.width / 2;
    const y = logo.y + logo.height / 2;
    const outside = y < panel.y || y > panel.y + panel.height || x < panel.x || x > panel.x + panel.width;
    expect(outside, "the point lies on the scrim, not on the sheet").toBe(true);
    await page.evaluate(() => {
      window.__stay = 1;
      window.__through = 0;
      document.addEventListener("click", (e) => !e.target.closest("dialog") && window.__through++, true);
    });
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(sheet(page)).toBeHidden();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => [window.__stay, window.__through])).toEqual([1, 0]);
  });

  test("after it opened on its own, the focus goes back to the row that had it", async ({ page }) => {
    await useFixture(page, { install: true });
    await openList(page);
    const row = page.locator("#list .show").first().locator("button.row");
    await row.focus();
    await page.keyboard.press("Enter"); // the show sheet
    await expect(page.locator("dialog.sheet-show")).toBeVisible();
    await page.keyboard.press("Escape"); // closed: the first show sheet closed brings the install sheet
    await expect(page.locator("dialog.sheet-show")).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator(".sheet-title")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await expect(row).toBeFocused();
    await expect(page.locator(".install-toast")).toBeVisible(); // Escape counts as «Später»
  });

  // The footer link «App installieren» moved into the Info sheet (S7): a card «Jahgenda als App» with
  // «So geht's», which opens the install sheet on top of Info.
  test("the Info sheet's card: «Jahgenda als App · So geht's», in French too", async ({
    page,
    browserName,
  }) => {
    await useFixture(page, { install: true });
    await openList(page);
    const info = await openInfo(page);
    const card = info.locator(".info-app");
    await expect(card).toContainText("Jahgenda als App");
    await card.getByRole("button", { name: "So geht's" }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator(".sheet-title")).toBeFocused();
    await sheet(page).locator(".sheet-close").click();
    await expect(sheet(page)).toBeHidden();
    await expect(info).toBeVisible(); // only the top sheet closed
    // The focus goes back to what had it: the button (WebKit focuses no button on a tap).
    if (browserName !== "webkit") await expect(card.getByRole("button", { name: "So geht's" })).toBeFocused();
    await page.goto("/?lang=fr");
    await expect(page.locator("#list .show").first()).toBeVisible();
    await openInfo(page);
    await expect(card).toContainText("Jahgenda en app");
    await expect(card.getByRole("button", { name: "Comment faire" })).toBeVisible();
  });
});

// Back closes the sheet and stays on the page – also right after a Wo choice closed its sheet (that sheet's
// back() goes first, then the install sheet pushes its own), over the Info sheet (the sheets stack: Back
// closes only the top one) and on Mein Plan (a tab: no entry of its own).
test.describe("Back", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.ios18 });
  test.beforeEach(async ({ page }) => {
    await useFixture(page, { install: true });
    await page.goto("about:blank"); // a real previous entry, so leaving the site would be observable
    await openList(page);
  });
  const onSite = (page) => expect(page).toHaveURL(/127\.0\.0\.1:\d+\//);
  const entry = (page) => page.evaluate(() => (history.state && history.state.overlay) || "");
  // The sheet's own entry is written once the opening tap (and a closing sheet's back()) is over.
  const sheetEntry = (page) => expect.poll(() => entry(page)).toMatch(/^sheet:/);

  test("a Wo choice, then at once the «App» pill: Back closes the install sheet", async ({ page }) => {
    const where = await openFilter(page, "where");
    // The tap closes the Wo sheet (its back() is on its way) and the pill is tapped straight after.
    await where.locator('[data-wo="bern"]').click();
    await pill(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(where).toBeHidden();
    await sheetEntry(page);
    await expect(page).toHaveURL(/#wo=bern$/);
    await page.goBack();
    await expect(sheet(page)).toBeHidden();
    await onSite(page);
    await expect(page.locator("#list .show").first()).toBeVisible();
    await expect(page).toHaveURL(/#wo=bern$/);
    await page.goBack(); // nothing left behind: the next Back leaves
    await expect(page).toHaveURL("about:blank");
  });

  test("Wann, then Info and its «So geht's»: Back closes one sheet at a time", async ({ page }) => {
    await openFilter(page, "when");
    await page.goBack();
    await expect(page.locator("dialog.sheet-when")).toBeHidden();
    const info = await openInfo(page);
    await sheetEntry(page);
    const infoEntry = await entry(page);
    await info.getByRole("button", { name: "So geht's" }).click();
    await expect(sheet(page)).toBeVisible();
    // The install sheet's own entry, on top of Info's.
    await expect.poll(() => entry(page)).toMatch(/^sheet:/);
    await expect.poll(() => entry(page)).not.toBe(infoEntry);
    await page.goBack();
    await expect(sheet(page)).toBeHidden();
    await expect(info).toBeVisible();
    await page.goBack();
    await expect(info).toBeHidden();
    await onSite(page);
    await page.goBack(); // nothing left behind: the next Back leaves
    await expect(page).toHaveURL("about:blank");
  });

  test("on Mein Plan: Back or ✕ closes only the sheet, the tab stays", async ({ page, isMobile }) => {
    await planShow(page);
    await expect(sheet(page)).toBeVisible(); // on its own after the first plan
    await sheet(page).locator(".sheet-close").click();
    await expect(sheet(page)).toBeHidden();
    await tab(page, "plan").click();
    const list = page.locator("#plan-title");
    await expect(list).toBeVisible();
    await pill(page).click();
    await sheetEntry(page);
    await page.goBack();
    await expect(sheet(page)).toBeHidden();
    await expect(list).toBeVisible();
    await pill(page).click();
    await sheetEntry(page);
    await sheet(page).locator(".sheet-close").click();
    await expect(sheet(page)).toBeHidden();
    await expect.poll(() => entry(page)).toBe("");
    await expect(list).toBeVisible();
    await expect(tab(page, "plan")).toHaveAttribute("aria-current", "page");
    await page.goBack(); // the tab has no entry of its own: Back leaves
    await expect(page).toHaveURL("about:blank");
  });
});

test.describe("iPhone Safari, iOS 26", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.ios26 });

  test("the ••• steps, the rescue line right under step ①, «Als Web-App öffnen»", async ({ page }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await pill(page).click();
    await expect(steps(page).nth(0)).toContainText("Tippe unten rechts auf");
    await expect(steps(page).nth(0).getByRole("img", { name: "Drei-Punkte-Knopf" }).first()).toBeVisible();
    await expect(steps(page).nth(0).locator(".install-note")).toHaveText(
      /^Kein\s*•••\s*unten rechts\? Öffne jahgenda\.ch zuerst in Safari\.$/,
    );
    await expect(steps(page).nth(2)).toHaveText(
      "«Als Web-App öffnen» an lassen und oben rechts «Hinzufügen» tippen",
    );
  });

  test("375×667 at 200 % text: ✕ and «Verstanden» stay on screen, the steps scroll inside", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // measured where it rests, not mid-slide
    await page.setViewportSize({ width: 375, height: 667 });
    await useFixture(page, { install: true });
    await openList(page);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await pill(page).click();
    await expect(sheet(page)).toBeVisible();
    const close = sheet(page).locator(".sheet-close");
    const ok = sheet(page).getByRole("button", { name: "Verstanden" });
    expect(await onScreen(page, close), "✕ on screen").toBe(true);
    expect(await onScreen(page, ok), "«Verstanden» on screen").toBe(true);
    const box = await sheet(page).locator(".sheet-panel").boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(667 + 1);
    const body = sheet(page).locator(".sheet-body");
    const [scrollH, clientH] = await body.evaluate((b) => [b.scrollHeight, b.clientHeight]);
    expect(scrollH, "the steps scroll inside the sheet").toBeGreaterThan(clientH);
    await body.evaluate((b) => (b.scrollTop = b.scrollHeight));
    await expect(sheet(page).locator(".install-tip")).toBeInViewport();
    expect(await onScreen(page, close), "✕ on screen").toBe(true);
    expect(await onScreen(page, ok), "«Verstanden» on screen").toBe(true);
  });
});

test.describe("in-app browsers", { tag: "@phone" }, () => {
  test.describe("Instagram on iPhone", () => {
    test.use({ userAgent: UA.instagram });
    test("«In Safari öffnen» with «Link kopieren», on its own after the first plan", async ({
      page,
      isMobile,
    }) => {
      await useFixture(page, { install: true });
      await openList(page);
      await planShow(page);
      await expect(sheet(page)).toBeVisible();
      await expect(sheet(page).locator(".sheet-title")).toHaveText("Jahgenda als App aufs iPhone");
      await expect(sheet(page)).toContainText("Hier drin geht das nicht.");
      await expect(sheet(page)).toContainText("«In Safari öffnen»");
      await expect(sheet(page).getByRole("img", { name: "Drei-Punkte-Knopf" })).toBeVisible();
      await expect(sheet(page).getByRole("button", { name: "Link kopieren" })).toBeVisible();
      await expect(sheet(page).locator(".install-steps")).toHaveCount(0);
    });
  });

  test.describe("Instagram on Android", () => {
    test.use({ userAgent: UA.androidInstagram });
    test("«⋮ → In Chrome öffnen» with «Link kopieren»", async ({ page, isMobile }) => {
      await useFixture(page, { install: true });
      await openList(page);
      await planShow(page);
      await expect(sheet(page)).toBeVisible();
      await expect(sheet(page).locator(".sheet-title")).toHaveText("Jahgenda als App");
      await expect(sheet(page)).toContainText("«In Chrome öffnen»");
      await expect(sheet(page).getByRole("img", { name: "Drei-Punkte-Menü" })).toHaveText("⋮");
      await expect(sheet(page).getByRole("button", { name: "Link kopieren" })).toBeVisible();
      await expect(sheet(page)).not.toContainText("Safari");
    });
  });
});

test.describe("Chrome on iPhone", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.crios });
  test("the address-bar steps, Safari recommended", async ({ page }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await pill(page).click();
    await expect(steps(page)).toHaveCount(3);
    await expect(steps(page).nth(0)).toContainText("Tippe in der Adresszeile auf Teilen");
    await expect(steps(page).nth(2)).toHaveText("Tippe auf «Hinzufügen»");
    await expect(sheet(page).locator(".install-tip")).toHaveText("Am zuverlässigsten geht es in Safari.");
  });
});

test.describe("the installed app", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.ios26 });
  test("standalone (navigator.standalone, display-mode): no pill, no sheet; Info says «Du nutzt die App ✓»", async ({
    page,
    isMobile,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { get: () => true, configurable: true });
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) =>
        /display-mode:\s*standalone/.test(q)
          ? {
              matches: true,
              media: q,
              onchange: null,
              addEventListener() {},
              removeEventListener() {},
              addListener() {},
              removeListener() {},
              dispatchEvent: () => false,
            }
          : mm(q);
    });
    await useFixture(page, { install: true });
    await openList(page);
    await expect(pill(page)).toHaveCount(0);
    await expect(page.locator("header .info-pill")).toBeVisible(); // Info is reachable in the app too
    // The installed app opens on Liste.
    await expect(tab(page, "list")).toHaveAttribute("aria-current", "page");
    await planShow(page);
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden();
    const info = await openInfo(page);
    await expect(info.locator(".info-app.done")).toHaveText(/^\s*Du nutzt die App\s*✓$/);
    await expect(info.locator('[data-info="install"]')).toHaveCount(0);
  });
});

test.describe("Android Chrome", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.android });
  test("with the browser's prompt: «Installieren» calls prompt(), and it is done", async ({ page }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await offerInstall(page, "accepted");
    await pill(page).click();
    await expect(sheet(page)).toContainText("Jahgenda als App – eigenes Icon, geht auch offline.");
    await sheet(page).getByRole("button", { name: "Installieren" }).click();
    await expect(sheet(page)).toBeHidden();
    expect(await page.evaluate(() => window.__prompted)).toBe(1);
    expect(await saved(page)).toMatchObject({ done: true });
  });

  test("without the prompt: the menu path, on its own after the first plan", async ({ page, isMobile }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await planShow(page);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toContainText("«App installieren» oder «Zum Startbildschirm hinzufügen»");
    await expect(sheet(page).getByRole("img", { name: "Drei-Punkte-Menü" })).toBeVisible();
  });
});

test.describe("desktop", { tag: "@phone" }, () => {
  test.use({ userAgent: UA.desktop });
  test("never on its own; the pill only once the browser offers install", async ({ page, isMobile }) => {
    await useFixture(page, { install: true });
    await openList(page);
    await expect(pill(page)).toHaveCount(0);
    await planShow(page);
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden();
    await offerInstall(page);
    await expect(pill(page)).toBeVisible();
    await planShow(page, 1);
    await quietMoment(page);
    await expect(sheet(page)).toBeHidden();
    await pill(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Installieren" })).toBeVisible();
  });
});
