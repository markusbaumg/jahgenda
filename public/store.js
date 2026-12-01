/* Jahgenda client-side storage.
 * Everything the page remembers for a visitor (Mein Plan, the install sheet's state, the language, the Wo
 * and Was filters) goes through this one object, so the backend can change later (localStorage today, a
 * database or account sync tomorrow) without touching the rest of the code. Values are JSON; every call is
 * safe in private mode or with blocked storage (falls back to an in-memory map for the page view). */
(() => {
  const PREFIX = "jahgenda.";
  const memory = new Map();

  const backend = {
    get(key) {
      try {
        return localStorage.getItem(PREFIX + key);
      } catch {
        return memory.has(key) ? memory.get(key) : null;
      }
    },
    set(key, raw) {
      memory.set(key, raw);
      try {
        localStorage.setItem(PREFIX + key, raw);
      } catch {
        /* private mode / quota: memory only */
      }
    },
    remove(key) {
      memory.delete(key);
      try {
        localStorage.removeItem(PREFIX + key);
      } catch {
        /* ignore */
      }
    },
  };

  window.jahStore = {
    /** Read a value; `fallback` when missing or unreadable. */
    get(key, fallback = null) {
      const raw = backend.get(key);
      if (raw === null || raw === undefined) return fallback;
      try {
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    /** Store any JSON-serialisable value. */
    set(key, value) {
      backend.set(key, JSON.stringify(value));
    },
    remove(key) {
      backend.remove(key);
    },
    /** Keys in use — documented here so a future migration knows what to move. */
    KEYS: {
      // Mein Plan (src/stores/plan.svelte.js): { showId: value } – any value counts as planned, new ones are
      // "interested" (the old stars stored "interested" | "going", so a rollback still reads them).
      MARKS: "marks",
      MARKS_MISSING: "marks.missing", // { showId: "YYYY-MM-DD" } – since when a planned id is missing from the data
      INSTALL: "install", // { auto, last, done } – the install sheet (src/stores/install.svelte.js)
      LANG: "lang", // "de" | "fr" | "en" – the language picked in the switch (src/i18n/i18n.svelte.js)
      // The remembered Wo and Was (src/stores/filters.svelte.js, read by src/lib/state-hash.js readMemory):
      // { v: 1, wo: region slug | "", art: [type slugs] ([] = every type), stil: style family | "" }.
      // Written only when the visitor changes Wo or Was, removed by «Zurücksetzen»; Suche, Wann and the tab
      // are never stored. Junk or another version reads as nothing stored (the defaults).
      FILTERS: "filters",
    },
  };

  // Keys of the old install / subscribe stickers (gone with the callout, PLAN §5.6): removed on every
  // load and never honoured, so a «Nie mehr zeigen» from the sticker does not hide the new install sheet.
  // «view», the remembered Liste / Kalender / Karte, goes too: the app always opens on Liste (PLAN S7).
  for (const key of ["install.dismissed", "visits", "callout.install", "callout.subscribe", "view"]) {
    backend.remove(key);
  }
})();
