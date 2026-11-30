// axe-core (WCAG 2.x A/AA) over every tab of the Mischpult, the owners' console, with the real data/ files
// and the real clock (no agenda fixture). One test per tab: the six in one test took ~30 s on CI and ran
// into the 30 s test timeout (2026-11-30); each tab on its own needs a few seconds.
const { test, expect } = require("@playwright/test");
const { axe } = require("./helpers");

const TABS = ["status", "laeufe", "aussortiert", "quellen", "prompt", "genres"];

test.describe("axe-core finds no WCAG A/AA violation", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The Prompt tab reads SKILL.md & co. from GitHub; a stub keeps the test offline.
    await page.route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ body: "# Test\n" }));
  });

  for (const id of TABS) {
    test(`Mischpult #${id}`, async ({ page }) => {
      await page.goto(`/mischpult.html#${id}`);
      await expect(page.locator('[role="tabpanel"]:visible').first()).toBeVisible();
      await axe(page, `Mischpult #${id}`);
    });
  }
});
