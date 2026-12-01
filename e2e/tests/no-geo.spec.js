// Distance and train are cut completely (redesign S4): even with the position already granted the page
// never touches navigator.geolocation – not on load, not in the Wo sheet, not in the calendar or on the
// map – and shows no distance, no «Distanz & Zug anzeigen», no SBB and no «you are here». An old link
// with the distance radius (#r=25) still opens, without it.
const {
  test,
  expect,
  useFixture,
  openList,
  tab,
  openFilter,
  filterClosed,
  FIXTURE,
  DEFAULT_HASH,
} = require("./helpers");

// The worst case for a silent auto-locate: the browser already allows the position.
test.use({ geolocation: { latitude: 46.9481, longitude: 7.4474 }, permissions: ["geolocation"] });

// Records every touch of the position API: the navigator.geolocation getter itself (so a feature check
// that reads it counts too, and every method call has to pass through it) and a permissions query for it.
async function spyOnGeo(page) {
  await page.addInitScript(() => {
    window.__geo = [];
    const desc = Object.getOwnPropertyDescriptor(Navigator.prototype, "geolocation");
    if (desc && desc.get)
      Object.defineProperty(Navigator.prototype, "geolocation", {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          window.__geo.push("navigator.geolocation");
          return desc.get.call(this);
        },
      });
    if (navigator.permissions && navigator.permissions.query) {
      const query = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => {
        if (d && d.name === "geolocation") window.__geo.push("permissions.query(geolocation)");
        return query(d);
      };
    }
  });
}
const geoCalls = (page) => page.evaluate(() => window.__geo);

test.beforeEach(async ({ page }) => {
  await spyOnGeo(page);
  await useFixture(page);
});

test("with the position granted, navigator.geolocation is never called", async ({ page }) => {
  await openList(page);
  await page.waitForTimeout(500); // the old silent auto-locate ran one tick after the rows
  expect(await geoCalls(page)).toEqual([]);
  // The rows: no distance, no placeholder, no SBB badge or action.
  for (const sel of [".dist", ".geo-hint", ".geo-ask", ".sbb", ".sbb-act"])
    await expect(page.locator(`#list .show ${sel}`), sel).toHaveCount(0);
  await expect(page.locator("#list")).not.toContainText(/Distanz|SBB|≈ \d/);

  // The Wo sheet: the regions only – no «Mein Standort», no radius, no «Am nächsten bei dir».
  const where = await openFilter(page, "where");
  for (const sel of ["#locate", "#where-radius", "#geo-status"])
    await expect(page.locator(sel), sel).toHaveCount(0);
  await expect(where.locator('[data-wo="bern"]')).toBeVisible();
  await expect(where).not.toContainText(/Standort|Umkreis|Distanz|nächsten/);
  await where.locator(".sheet-close").click();
  await filterClosed(page, "where");

  // The calendar and the map: no position either, and no «you are here» pin.
  await tab(page, "calendar").click();
  await expect(page.locator("#calendar")).toBeVisible();
  await tab(page, "map").click();
  await expect(page.locator("#map-view")).toBeVisible();
  // Leaflet comes from the net: wait for the map, or for its offline note when the net is not there.
  await expect(page.locator("#map.leaflet-container, #map .map-note.offline").first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("#map .you-icon")).toHaveCount(0);
  expect(await geoCalls(page)).toEqual([]);
});

test("an old link with the distance radius (#r=25) is dropped silently", async ({ page }) => {
  await page.goto("/#wo=BE&r=25");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(page.locator("#list .show")).toHaveCount(2); // the canton still applies, as its region
  await expect(page.locator("#toggle-where .fl-val")).toHaveText("Bern & Solothurn");
  await expect(page.locator("#results")).not.toContainText(/km|Umkreis/);
  // A filter link without art= is every type, and the address now says so.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#wo=bern&art=all");
  await expect(page.locator(".link-note")).toBeHidden(); // no «Show nicht mehr in der Agenda»
  expect(await geoCalls(page)).toEqual([]);
});

// Nothing but the radius is no filter link: the page opens as on a first visit (Konzert + Festival).
test("a link with nothing but the old radius (#r=25) opens the plain list", async ({ page }) => {
  await page.goto("/#r=25");
  await expect(page.locator("#list .show").first()).toBeVisible();
  await expect(page.locator("#list .show")).toHaveCount(FIXTURE.byDefault); // only the first visit's Art
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(DEFAULT_HASH);
  await expect(page.locator(".link-note")).toBeHidden();
  expect(await geoCalls(page)).toEqual([]);
});
