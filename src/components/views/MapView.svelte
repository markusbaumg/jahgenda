<script>
  /* Karte (PLAN §3.1 I, §5.5, story S10): Leaflet + OpenStreetMap, fetched from unpkg (pinned by SRI) only
   * when the map is first opened.
   * - The map fills the room between the filter line and the tab bar (no header on this tab, views.css): the
   *   page never scrolls under it, so a one-finger drag can never trap you; the tab bar is the way out.
   * - It is fitted to the filtered pins (max zoom 12) whenever they change – not when only a pin's look does
   *   (a plan made in a show sheet over the map keeps the visitor's zoom). One striped pin per venue (rooms of
   *   one house share a pin), pins that would overlap at the current zoom fold into a cluster badge (a tap
   *   zooms in).
   * - A pin opens the venue sheet with that venue's rows (VenueSheet.svelte); a row there opens the show
   *   sheet on top of it. No jump to the list, no legend, no «you are here».
   * - «Auf der Karte zeigen» in a show sheet opens this tab centred on that venue (views.showOnMap); that
   *   show has its pin even when the filters leave it out (views.shown).
   * - Offline (or when Leaflet cannot be fetched): «Die Karte braucht Internet. Die Liste geht auch
   *   offline.» with [Zur Liste]. Leaflet owns the DOM inside #map. */
  import { onMount } from "svelte";
  import { isFestival } from "../../stores/agenda.svelte.js";
  import { views, hasPosition, LEAFLET, LEAFLET_SRI } from "../../stores/views.svelte.js";
  import { nShows } from "../../stores/filters.svelte.js";
  import { t } from "../../i18n/i18n.svelte.js";

  let {
    shows, // the filtered shows (the same the list shows), and the one «Auf der Karte zeigen» asked for
    active = false, // the map is the view on screen
    marks = {}, // { id: value } – Mein Plan (any value counts as planned)
  } = $props();

  let mapEl = $state();
  let online = $state(typeof navigator === "undefined" || navigator.onLine !== false);
  let leafletReady = $state(typeof window !== "undefined" && Boolean(window.L));

  const touch = typeof matchMedia === "function" && matchMedia("(hover: none)").matches; // zoom bottom right
  // Two venues closer than ~120 m (the rooms of one house) share a pin. At that scale a flat-earth
  // approximation is plenty: one degree of latitude is 111.2 km, a degree of longitude shrinks with cos(lat).
  const samePlace = (a, b) =>
    Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111.2 < 0.12;

  // --- Leaflet on demand ------------------------------------------------------------------------
  // The map's two hosts are contacted only from here, once the map is opened – never on a page load: the
  // privacy page (datenschutz.html) says that a visitor who never opens the map contacts neither, so
  // index.html has no preconnect. While Leaflet downloads, the handshake with the tile server runs alongside.
  const TILES = "https://tile.openstreetmap.org";
  let leafletLoading = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (leafletLoading) return leafletLoading;
    if (!document.querySelector(`link[rel="preconnect"][href="${TILES}"]`)) {
      const warm = document.createElement("link");
      warm.rel = "preconnect";
      warm.href = TILES;
      document.head.appendChild(warm);
    }
    leafletLoading = new Promise((resolve, reject) => {
      // Wait for the stylesheet as well, so the first pins are not unstyled.
      const cssReady = new Promise((done) => {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = `${LEAFLET}.css`;
        css.integrity = LEAFLET_SRI.css;
        css.crossOrigin = "";
        css.onload = css.onerror = done;
        document.head.appendChild(css);
      });
      const js = document.createElement("script");
      js.src = `${LEAFLET}.js`;
      js.integrity = LEAFLET_SRI.js;
      js.crossOrigin = "";
      js.onload = () => cssReady.then(resolve);
      js.onerror = () => {
        leafletLoading = null;
        reject(new Error("Leaflet konnte nicht geladen werden"));
      };
      document.head.appendChild(js);
    });
    return leafletLoading;
  }

  // «Die Karte braucht Internet» (§3.1 I): offline, or Leaflet could not be fetched – with the way to the list.
  // Markup inside #map (Leaflet takes the element over once it is in), «Zur Liste» handled by onclick below.
  const offlineNote = () =>
    `<div class="map-note offline"><p>${t("map.offline")}</p>` +
    `<button type="button" class="sheet-btn" data-view-link="list">${t("map.toList")}</button></div>`;

  // --- The map ----------------------------------------------------------------------------------
  let map = null;
  let markerLayer = null;
  let clusterLayer = null;
  let pins = []; // { lat, lon, marker, shows } – every venue pin of the current render, clustered by zoom
  let pinSignature = ""; // the grouping of the last layoutPins(): unchanged → the layers stay
  let fitted = ""; // the pins the view was last fitted to: the same ones again → the visitor's view stays
  let centred = null; // the last «Auf der Karte zeigen» the view was centred on (views.mapFocus)

  // The map's box also changes without a window resize – the filter line and the tab bar grow when the text
  // does or a font arrives (--bar-h, --dock) – and Leaflet only follows window resizes. Told the new size,
  // it keeps the view's centre: a lone pin stays mid-map instead of sliding under the attribution at the
  // bottom edge. In the next frame, as Leaflet does on a window resize; not while the tab is hidden (no box).
  let resizeFrame = 0;
  const sizes =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          cancelAnimationFrame(resizeFrame);
          resizeFrame = requestAnimationFrame(() => {
            if (map && mapEl && mapEl.offsetWidth) map.invalidateSize();
          });
        })
      : null;

  // Pins that would sit on top of each other at the current zoom (the whole Mittelland at the start view
  // of a portrait phone: 57 pins in a 160 px patch, 42 of them unreachable) are folded into one cluster
  // badge; a tap on it zooms into that group until the pins come apart. Re-run on every zoom.
  const CLUSTER_PX = 50;
  function layoutPins() {
    const L = window.L;
    if (!map || !pins.length) return;
    const zoom = map.getZoom();
    const groups = [];
    for (const p of [...pins].sort((a, b) => b.shows - a.shows)) {
      const px = map.project([p.lat, p.lon], zoom);
      const g = groups.find((x) => x.px.distanceTo(px) < CLUSTER_PX);
      if (g) g.members.push(p);
      else groups.push({ px, members: [p] });
    }
    const signature = groups.map((g) => g.members.map((p) => `${p.lat},${p.lon}`).join("|")).join(";");
    if (signature === pinSignature) return;
    pinSignature = signature;
    if (clusterLayer) clusterLayer.remove();
    clusterLayer = L.layerGroup().addTo(map);
    for (const p of pins) p.marker.remove();
    for (const g of groups) {
      if (g.members.length === 1) {
        g.members[0].marker.addTo(markerLayer);
        continue;
      }
      const n = g.members.reduce((sum, p) => sum + p.shows, 0);
      const lat = g.members.reduce((sum, p) => sum + p.lat, 0) / g.members.length;
      const lon = g.members.reduce((sum, p) => sum + p.lon, 0) / g.members.length;
      const title = t("map.cluster", { clubs: g.members.length, shows: n });
      const cluster = L.marker([lat, lon], {
        icon: L.divIcon({
          className: "cluster-icon",
          html: `<span><b>${n}</b></span>`, // the shows, as on the pins
          iconSize: [44, 44],
          iconAnchor: [22, 40], // sits on its spot like a pin, so pin heads and badges share one height
        }),
        title,
        zIndexOffset: 500,
      });
      cluster.on("add", () => cluster.getElement().setAttribute("aria-label", title));
      // (Enter on the focused badge arrives as a click: Leaflet's keyboard handling for markers.)
      cluster.on("click", () =>
        map.fitBounds(
          g.members.map((p) => [p.lat, p.lon]),
          { padding: [48, 48], maxZoom: 16 },
        ),
      );
      cluster.addTo(clusterLayer);
    }
  }

  function createMap() {
    const L = window.L;
    mapEl.innerHTML = "";
    // Half zoom steps: the start view fits the country one notch closer on a portrait phone.
    map = L.map(mapEl, { scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.5 });
    // Leaflet's own controls get German tooltips. On touch screens the zoom buttons sit bottom right,
    // in the thumb's reach.
    L.control
      .zoom({
        zoomInTitle: t("map.zoomIn"),
        zoomOutTitle: t("map.zoomOut"),
        position: touch ? "bottomright" : "topleft",
      })
      .addTo(map);
    map.attributionControl.setPrefix(
      `<a href="https://leafletjs.com" title="${t("map.leafletTitle")}" target="_blank" rel="noopener">Leaflet</a>`,
    );
    // Until the first tiles are painted the frame is a plain dark square with pins floating on it: a
    // «Karte wird geladen …» corner note (CSS .map.tiles-pending, text from data-loading) says that the map is still on its way.
    mapEl.classList.add("tiles-pending");
    L.tileLayer(`${TILES}/{z}/{x}/{y}.png`, {
      maxZoom: 19,
      className: "map-tiles",
      attribution: `&copy; ${t("map.osm", {
        osm: `<a href="https://www.openstreetmap.org/copyright" title="${t("map.osmTitle")}">OpenStreetMap</a>`,
      })}`,
    })
      .once("load", () => mapEl.classList.remove("tiles-pending"))
      .addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    map.on("zoomend", layoutPins);
    sizes?.observe(mapEl);
  }

  // Google-Maps-style pins, filled with the red/gold/green stripes. Centre by role (§3.12): dark dot =
  // venue, gold star = a show in Mein Plan, gold dot = festival. Count badge = shows at this venue.
  let pinSeq = 0;
  const PIN_PATH = "M14 1C7 1 1.5 6.5 1.5 13.5c0 9.5 12.5 25 12.5 25s12.5-15.5 12.5-25C26.5 6.5 21 1 14 1z";
  const STAR = "M14 7.6l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z";
  function pinSvg(kind, id) {
    const centre =
      kind === "going"
        ? `<circle cx="14" cy="13.5" r="7.5" fill="#14110e"/><path d="${STAR}" fill="#f2b632"/>`
        : kind === "festival"
          ? `<circle cx="14" cy="13.5" r="6.5" fill="#14110e"/><circle cx="14" cy="13.5" r="4" fill="#f2b632"/>`
          : `<circle cx="14" cy="13.5" r="5.5" fill="#14110e"/>`;
    return (
      `<svg viewBox="0 0 28 40" width="28" height="40" aria-hidden="true">` +
      `<clipPath id="${id}"><path d="${PIN_PATH}"/></clipPath>` +
      `<g clip-path="url(#${id})"><rect x="0" y="0" width="28" height="12" fill="#d8342f"/>` +
      `<rect x="0" y="12" width="28" height="9" fill="#f2b632"/><rect x="0" y="21" width="28" height="20" fill="#1e8f4e"/></g>` +
      `<path d="${PIN_PATH}" fill="none" stroke="#14110e" stroke-width="2"/>${centre}</svg>`
    );
  }
  function pinIcon(kind, count) {
    return window.L.divIcon({
      className: `pin-icon${kind === "going" ? " going" : ""}${kind === "festival" ? " festival" : ""}`,
      html: pinSvg(kind, `pin${++pinSeq}`) + (count > 1 ? `<b>${count}</b>` : ""),
      iconSize: [28, 40],
      iconAnchor: [14, 39],
    });
  }

  function renderMap(visible, marks, focus) {
    const L = window.L;
    if (!map) createMap();
    markerLayer.clearLayers();
    pins = [];
    pinSignature = "";
    const pinKind = (items) =>
      items.some((x) => marks[x.id]) ? "going" : items.some(isFestival) ? "festival" : "venue";
    // One pin per venue; venues at (almost) the same spot – the rooms of one house, like the Reitschule
    // in Bern – share one pin, otherwise the lower pin could never be tapped.
    const venues = new Map();
    for (const s of visible.filter(hasPosition)) {
      const key = `${s.venue}|${s.city}`;
      if (!venues.has(key)) venues.set(key, { s, items: [] });
      venues.get(key).items.push(s);
    }
    const places = [];
    for (const v of venues.values()) {
      const near = places.find((p) => samePlace(p.s, v.s));
      if (near) near.venues.push(v);
      else places.push({ s: v.s, venues: [v] });
    }
    const points = [];
    for (const { s, venues: vs } of places) {
      const items = vs.flatMap((v) => v.items).sort((a, b) => a._day - b._day);
      const names = vs.map((v) => v.s.venue).join(", ");
      const title = t("map.pinTitle", { names, city: s.city, count: nShows(items.length) });
      const marker = L.marker([s.lat, s.lon], {
        icon: pinIcon(pinKind(items), items.length),
        riseOnHover: true,
        zIndexOffset: items.length * 10, // the busier pin on top where pins still overlap
        title,
      });
      // The venue sheet: its rows, the pin gets the focus back. (Enter on a focused pin arrives as a click.)
      const place = {
        title: vs.map((v) => v.s.venue).join(" · "),
        city: s.city,
        canton: s.canton,
        items,
      };
      // The pin as it is when asked: a redraw (a plan made meanwhile) replaces the element.
      const pinNow = () => pins.find((p) => p.lat === s.lat && p.lon === s.lon)?.marker.getElement() || null;
      marker.on("click", () => views.openVenue(place, pinNow));
      // Leaflet names a pin by its text (the count badge): give it the venue instead. The element exists
      // once the marker is on the map, which happens after fitBounds() below (the map has no view yet).
      marker.on("add", () => {
        const el = marker.getElement();
        el.setAttribute("aria-label", title);
        el.setAttribute("aria-haspopup", "dialog");
        el.setAttribute("role", "button");
      });
      pins.push({ lat: s.lat, lon: s.lon, marker, shows: items.length });
      points.push([s.lat, s.lon]);
    }
    map.invalidateSize();
    // «Auf der Karte zeigen»: that venue, close enough for its pin to stand alone; else every filtered pin
    // – when they are other pins than last time.
    const key = points.map((p) => p.join()).join(";");
    if (focus && focus !== centred && hasPosition(focus.show)) {
      map.setView([focus.show.lat, focus.show.lon], 15, { animate: false });
      centred = focus;
    } else if (key !== fitted) {
      if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 12, animate: false });
      else map.setView([46.8, 8.2], 7, { animate: false });
    }
    fitted = key;
    layoutPins();
  }

  // Draw whenever the map is on screen and its input changes (filters, plan).
  $effect(() => {
    if (!active || !mapEl) return;
    const visible = shows;
    const m = marks;
    const focus = views.mapFocus;
    if (!leafletReady) {
      if (map) return; // (never: the map exists only once Leaflet is in)
      if (!online) {
        mapEl.innerHTML = offlineNote();
        return;
      }
      mapEl.innerHTML = `<p class="map-note">${t("map.loading")}</p>`;
      loadLeaflet().then(
        () => (leafletReady = true),
        () => {
          if (!window.L) mapEl.innerHTML = offlineNote();
        },
      );
      return;
    }
    renderMap(visible, m, focus); // tracked: a language switch renames the pins
  });

  onMount(() => {
    // Back online while the offline note shows: the map loads now.
    const up = () => (online = true);
    const down = () => (online = false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      sizes?.disconnect();
      cancelAnimationFrame(resizeFrame);
    };
  });

  // «Zur Liste» in the offline note.
  function onclick(e) {
    const a = e.target.closest("[data-view-link]");
    if (!a) return;
    e.preventDefault();
    views.setTab(a.dataset.viewLink);
  }
</script>

<div id="map-view" class="map-view" hidden={!active}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (only the «Zur Liste» button inside the offline note) -->
  <div
    id="map"
    class="map"
    role="region"
    aria-label={t("map.label")}
    data-loading={t("map.loading")}
    bind:this={mapEl}
    {onclick}
  ></div>
</div>
