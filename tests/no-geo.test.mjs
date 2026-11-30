// Guard for the redesign story S4 «Cut distance and train completely» (owner, 2026-11-30: «the distance
// doesn't make sense»): the page has no position code at all – no permission prompt, no distances, no SBB link. Venue coordinates stay in the
// data (the map pins use them); what must never come back is code that asks the visitor where they are.
// Run: make test (node --test).
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEXT = /\.(js|mjs|svelte|css|html|json)$/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (TEXT.test(name)) yield path;
  }
}

// Every hit as «path:line: text», so a failure names the place.
function hits(paths, re) {
  const out = [];
  for (const path of paths)
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (re.test(line)) out.push(`${relative(ROOT, path)}:${i + 1}: ${line.trim()}`);
      });
  return out;
}

// The page as it ships: src/ plus the entry page and the static scripts copied as they are.
const PAGE = [
  ...files(join(ROOT, "src")),
  join(ROOT, "index.html"),
  ...readdirSync(join(ROOT, "public"))
    .filter((n) => TEXT.test(n))
    .map((n) => join(ROOT, "public", n)),
];

test("the word «geolocation» appears nowhere in src/ (nor in index.html or public/)", () => {
  assert.deepEqual(hits(PAGE, /geolocation|getCurrentPosition|watchPosition/i), []);
});

test("no SBB timetable link and no distance helper is left in the page", () => {
  assert.deepEqual(hits(PAGE, /sbb\.ch|sbbUrl|distanceKm|formatKm/), []);
});
