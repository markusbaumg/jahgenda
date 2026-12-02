// The privacy page (datenschutz.html, src/privacy/): the three languages in step, the names in one place,
// the rendered HTML, and the drift guards – the hosts the map contacts and the keys the page stores must be
// the ones the text names. Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import POLICY, { RESPONSIBLE, CONTACT, UPDATED } from "../src/privacy/texts.js";
import {
  LANGS,
  renderArticle,
  renderPolicy,
  renderLangs,
  responsible,
  updated,
  inline,
} from "../src/privacy/render.js";
import { PRIVACY_PAGE, privacyHref } from "../src/lib/privacy.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const blocks = (lang) => POLICY[lang].sections.flatMap((s) => s.body);
const text = (lang) => JSON.stringify(POLICY[lang]);
const links = (s) => [...s.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);

test("German, French and English: the same sections, blocks, lists and links", () => {
  assert.deepEqual(LANGS, ["de", "fr", "en"]);
  const shape = (lang) =>
    POLICY[lang].sections.map((s) => s.body.map((b) => (Array.isArray(b) ? `list ${b.length}` : "p")));
  for (const lang of ["fr", "en"]) {
    assert.deepEqual(shape(lang), shape("de"), `${lang}: other sections or blocks than de`);
    assert.deepEqual(links(text(lang)), links(text("de")), `${lang}: other links than de`);
    for (const ph of ["{responsible}", "{mail}", "{date}"])
      assert.equal(text(lang).split(ph).length, text("de").split(ph).length, `${lang}: ${ph} count`);
    for (const key of ["title", "lead", "updated", "back", "home"])
      assert.ok(POLICY[lang][key], `${lang}.${key}`);
  }
});

// Brackets and parentheses pair up in every block (a link's «](…)» once left a stray «)» behind).
test("every block's brackets and parentheses pair up", () => {
  for (const lang of LANGS)
    for (const b of [POLICY[lang].lead, ...blocks(lang).flat()]) {
      const plain = String(b).replace(/\]\([^)\s]+\)/g, "]");
      for (const [open, close] of ["()", "[]", "«»"])
        assert.equal(
          plain.split(open).length,
          plain.split(close).length,
          `${lang}: ${open}${close} in «${b}»`,
        );
    }
});

test("the names of the responsible people are in one place of the source", () => {
  assert.deepEqual(RESPONSIBLE, ["Markus Baumgartner", "Seraina Wieckert"]);
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|svelte|html|css|json)$/.test(e.name)) files.push(p);
    }
  };
  for (const dir of ["src", "public"]) walk(dir);
  files.push("index.html", "datenschutz.html", "mischpult.html", "vite.config.js");
  for (const name of ["Baumgartner", "Wieckert"]) {
    const hits = files.filter((f) => read(f).includes(name));
    assert.deepEqual(hits, [path.join("src", "privacy", "texts.js")], `${name} outside texts.js`);
    assert.equal(read("src/privacy/texts.js").split(name).length, 2, `${name} more than once in texts.js`);
  }
});

test("the names, the date and the contact in each language", () => {
  assert.equal(responsible("de"), "Markus Baumgartner und Seraina Wieckert");
  assert.equal(responsible("fr"), "Markus Baumgartner et Seraina Wieckert");
  assert.equal(responsible("en"), "Markus Baumgartner and Seraina Wieckert");
  assert.equal(UPDATED, "2026-12-01");
  assert.equal(updated("de"), "1. Dezember 2026");
  assert.equal(updated("fr"), "1er décembre 2026");
  assert.equal(updated("en"), "1 December 2026");
  assert.equal(CONTACT, "info@jahgenda.ch");
});

test("the rendered page: one article per language with its lang, h1, sections, date and way back", () => {
  const html = renderPolicy();
  const articles = [...html.matchAll(/<article class="pv" id="(\w+)" lang="([\w-]+)"/g)].map((m) => [
    m[1],
    m[2],
  ]);
  assert.deepEqual(articles, [
    ["de", "de-CH"],
    ["fr", "fr-CH"],
    ["en", "en-GB"],
  ]);
  for (const lang of LANGS) {
    const a = renderArticle(lang);
    assert.equal(a.match(/<h1\b/g).length, 1, `${lang}: one h1`);
    assert.equal(a.match(/<h2>/g).length, POLICY[lang].sections.length, `${lang}: an h2 per section`);
    assert.ok(a.includes(responsible(lang)), `${lang}: the names`);
    assert.ok(a.includes(updated(lang)), `${lang}: the date`);
    assert.ok(a.includes(`<a href="mailto:${CONTACT}">${CONTACT}</a>`), `${lang}: the mail link`);
    assert.ok(a.includes(`<a href="${POLICY[lang].home}">`), `${lang}: back to the agenda`);
    assert.doesNotMatch(a, /\{\w+\}|\]\(/, `${lang}: a placeholder or link syntax left`);
  }
  // The only address on the page is the site's own.
  const mails = new Set(html.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g));
  assert.deepEqual([...mails], [CONTACT]);
  // Every link to another site is https and opens apart from the page.
  for (const m of html.matchAll(/<a href="(https?:[^"]+)"([^>]*)>/g)) {
    assert.match(m[1], /^https:\/\//, m[1]);
    assert.match(m[2], /rel="noopener"/, m[1]);
  }
  assert.match(renderLangs(), /<a href="#de" lang="de-CH" hreflang="de" data-lang="de">Deutsch<\/a>/);
  assert.match(renderLangs(), /href="#fr"[^>]*>Français</);
  assert.match(renderLangs(), /href="#en"[^>]*>English</);
});

test("text is escaped; only https, mailto and the site's own links pass", () => {
  assert.equal(
    inline("a <b> & [x](https://example.org/?a=1&b=2)", "de"),
    'a &lt;b&gt; &amp; <a href="https://example.org/?a=1&amp;b=2" target="_blank" rel="noopener">x</a>',
  );
  assert.throws(() => inline("[x](javascript:alert(1))", "de"), /neither https/);
  assert.throws(() => inline("[x](http://example.org)", "de"), /neither https/);
  assert.throws(() => inline("{nobody}", "de"), /unknown placeholder/);
});

// When the map moves to another provider, the text that names its hosts has to move with it.
test("the hosts the map contacts are the ones the text names, in every language", () => {
  const leaflet = /export const LEAFLET = "(https:\/\/[^/"]+)/.exec(read("src/stores/views.svelte.js"))[1];
  const tiles = /const TILES = "(https:\/\/[^/"]+)"/.exec(read("src/components/views/MapView.svelte"))[1];
  assert.equal(new URL(leaflet).host, "unpkg.com");
  assert.equal(new URL(tiles).host, "tile.openstreetmap.org");
  for (const lang of LANGS)
    for (const host of [new URL(leaflet).host, new URL(tiles).host])
      assert.ok(text(lang).includes(host), `${lang}: ${host} not named`);
  // The page never asks the browser to reach out to them before the map opens.
  assert.doesNotMatch(
    read("index.html"),
    /<link[^>]+rel="(preconnect|dns-prefetch|prefetch|preload)"[^>]+href="https?:/,
  );
});

// Every key the page stores (public/store.js KEYS) is one the text explains; a new key needs a line there.
test("every key in jahStore and the one sessionStorage key are explained", () => {
  const keys = [...read("public/store.js").matchAll(/^\s+([A-Z_]+): "([\w.]+)",/gm)].map((m) => m[2]);
  assert.deepEqual(keys.sort(), ["filters", "install", "lang", "marks", "marks.missing"]);
  const words = {
    marks: { de: "Mein Plan", fr: "Mon programme", en: "My plan" },
    "marks.missing": {
      de: "nicht mehr in der Agenda",
      fr: "n'est plus dans l'agenda",
      en: "no longer in the agenda",
    },
    filters: { de: "Filter Wo und Was", fr: "filtres Où et Quoi", en: "Where and What filters" },
    lang: { de: "Deine Sprache", fr: "Ta langue", en: "Your language" },
    install: { de: "Installieren", fr: "installer", en: "install" },
  };
  for (const key of keys)
    for (const lang of LANGS)
      assert.ok(text(lang).includes(words[key][lang]), `${lang}: «${key}» not explained`);
  // sessionStorage: only the auto-update guard of the PWA store (the policy's «solange der Tab offen ist»).
  const session = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|svelte)$/.test(e.name) && read(p).includes("sessionStorage")) session.push(p);
    }
  };
  walk("src");
  assert.deepEqual(session, [path.join("src", "stores", "pwa.svelte.js")]);
  assert.ok(blocks("de").some((b) => String(b).includes("solange der Tab offen ist")));
});

test("the app links the privacy page in its language", () => {
  assert.equal(PRIVACY_PAGE, "datenschutz.html");
  assert.equal(privacyHref("de"), "datenschutz.html");
  assert.equal(privacyHref("fr"), "datenschutz.html#fr");
  assert.equal(privacyHref("en"), "datenschutz.html#en");
  assert.equal(privacyHref("it"), "datenschutz.html");
});
