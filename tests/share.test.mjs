// src/lib/share.js: one clipboard behaviour for every copy button (the feed's «Adresse kopieren»), and the
// guard that sharing stays cut (owner decision 2026-11-30): navigator.share only where the plan allows it,
// no WhatsApp link anywhere. navigator is faked per test. Run: make test.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { copyText } from "../src/lib/share.js";

function withNavigator(nav, fn) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  return Promise.resolve(fn()).finally(() => {
    if (desc) Object.defineProperty(globalThis, "navigator", desc);
    else delete globalThis.navigator;
  });
}

test("copyText: copied, denied, no clipboard, and a write that never answers", async () => {
  let written = "";
  await withNavigator({ clipboard: { writeText: async (t) => void (written = t) } }, async () => {
    assert.equal(await copyText("https://jahgenda.ch/jahgenda.ics"), "copied");
  });
  assert.equal(written, "https://jahgenda.ch/jahgenda.ics");
  await withNavigator(
    { clipboard: { writeText: async () => Promise.reject(new Error("denied")) } },
    async () => {
      assert.equal(await copyText("x"), "failed");
    },
  );
  await withNavigator({}, async () => assert.equal(await copyText("x"), "failed"));
  await withNavigator({ clipboard: { writeText: () => new Promise(() => {}) } }, async () => {
    assert.equal(await copyText("x", { timeout: 20 }), "failed");
  });
});

// --- The guard (plan §0.5, A1) --------------------------------------------------------------------------
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEXT = /\.(js|mjs|svelte|css|html|json|txt|md)$/;
function textFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return textFiles(p);
    return TEXT.test(e.name) ? [p] : [];
  });
}
// file:line for every line of the page's source that matches `re`.
function hits(re, files) {
  return files.flatMap((p) =>
    readFileSync(p, "utf8")
      .split("\n")
      .flatMap((line, i) => (re.test(line) ? [`${relative(ROOT, p)}:${i + 1}`] : [])),
  );
}
const SRC = textFiles(join(ROOT, "src"));

// The show sheet's one «Teilen» (src/lib/share.js) and the per-show .ics fallback (src/lib/actions.js) may
// call the share sheet; nothing else – no row, list or filter sharing comes back by accident.
const SHARE_OK = new Set(["src/lib/share.js", "src/lib/actions.js"]);
const NAVIGATOR_SHARE =
  /\bnavigator\s*(\?\.|\.)\s*share\b|\bnavigator\s*\[\s*["'`]share["'`]\s*\]|["'`]share["'`]\s+in\s+navigator\b/;

test("guard: navigator.share only in src/lib/share.js and src/lib/actions.js", () => {
  assert.ok(SRC.length > 50, `the guard reads src/ (${SRC.length} files)`);
  const found = hits(NAVIGATOR_SHARE, SRC).filter((h) => !SHARE_OK.has(h.replace(/:\d+$/, "")));
  assert.deepEqual(found, [], "navigator.share outside the show sheet's «Teilen» and the .ics fallback");
  // The pattern itself: what the cut buttons used, and what must not count.
  for (const s of [
    "navigator.share(data)",
    "Boolean(navigator.share)",
    'navigator["share"]',
    '"share" in navigator',
  ])
    assert.ok(NAVIGATOR_SHARE.test(s), s);
  for (const s of ["navigator.canShare", "share.js", "navigator.clipboard"])
    assert.ok(!NAVIGATOR_SHARE.test(s), s);
});

test("guard: no WhatsApp link anywhere in src/, index.html or public/", () => {
  const WA = /\bwa\.me\b|api\.whatsapp\.com|\bwhatsapp:\/\//i;
  const files = [...SRC, ...textFiles(join(ROOT, "public")), join(ROOT, "index.html")];
  assert.deepEqual(hits(WA, files), [], "a WhatsApp link (wa.me) is back");
  assert.ok(WA.test("https://wa.me/?text=x") && WA.test("whatsapp://send?text=x"));
});
