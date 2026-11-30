/* The link contract: short per-show hashes and the one parser for every hash the page writes or accepts.
 * Every shared link depends on shortId, so the algorithm must never change (pinned by tests/lib.test.mjs). */

// Short, stable hash per show for links: FNV-1a over the id, base36 (6-7 chars), e.g. #k3f9zq.
export function shortId(id) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// Hash parts come from a URL someone typed or pasted: a bad escape («%E0») gives the raw text back
// instead of throwing. Every decoder of a hash part goes through this (the agenda, Meine Shows, the Mischpult).
export function safeDecode(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

// One parser for every hash the page writes or accepts: #<short hash or id> (a show), #m=<list> /
// #mine=<list> (an old shared list: recognised, so «m=zzzz» is never read as a show, then dropped by
// dropListLink) and #view=<name> (the view switch); parts may be combined with "&" in any order, e.g.
// #view=map&m=…. Returns { id, mine, view } with "" for what is absent; a bad escape in the id never
// throws. `views` lists the view names that count.
export function parseHash(hash, views = ["list", "calendar", "map"]) {
  const out = { id: "", mine: "", view: "" };
  for (const part of String(hash || "")
    .replace(/^#/, "")
    .split("&")) {
    if (/^(mine|m)=/.test(part)) out.mine = part.replace(/^(mine|m)=/, "");
    else if (part.startsWith("view=")) {
      const v = part.slice(5);
      if (views.includes(v)) out.view = v;
    } else if (part && !out.id) {
      out.id = safeDecode(part);
    }
  }
  return out;
}

// Old list links go silent (sharing is cut, 2026-11-30): the hash without its m= / mine= parts – the
// ones parseHash reads as `mine` – and without empty parts, joined by "&" again ("" when nothing else is
// left); null when the hash has no such part, so there is nothing to rewrite.
export function dropListLink(hash) {
  const parts = String(hash || "")
    .replace(/^#/, "")
    .split("&");
  const isList = (part) => /^(mine|m)=/.test(part);
  if (!parts.some(isList)) return null;
  return parts.filter((part) => part && !isList(part)).join("&");
}
