/* Vite build of the Jahgenda page (story #33), of the Mischpult, the owners' console (story #55), and of the
 * privacy page (Datenschutz, 2026-12-01) – three entries, index.html, mischpult.html and datenschutz.html.
 * Static files live in public/ (img, fonts, the log/review redirects to the Mischpult and the plain scripts);
 * the styles in src/styles/index.css (cascade order) and next to the components; the manifest and dist/sw.js
 * come from vite-plugin-pwa; data/ stays at the repo root as the scraper's contract and is copied into
 * dist/data by the plugin below. */
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { VitePWA } from "vite-plugin-pwa";
import de from "./src/i18n/de.js";
import fr from "./src/i18n/fr.js";
import en from "./src/i18n/en.js";
import { renderLangs, renderPolicy } from "./src/privacy/render.js";

// Files beside the bundle that the build copies into dist/ (and the dev server serves from the root):
// the data contract, the scraper's source list (mischpult.html reads scraper/sources.json for its Portale,
// Suchen and Festivals tables, as on the vanilla site that published the whole repo) and the design pages
// (design/logos.html is a recorded URL on the live site).
const COPIES = [
  ["data", "data", (f) => f.endsWith(".json")],
  ["scraper/sources.json", "scraper/sources.json"],
  ["design", "design", (f) => /\.(html|png)$/.test(f)],
];

// The design page design/logos.html (a recorded live URL) links one plain style.css: the page's own
// stylesheets, concatenated in the order src/styles/index.css imports them – the same cascade as the bundle.
// No page a visitor opens uses it (index.html and mischpult.html load assets/*.css; log/review are bare
// redirects), so it is not in the precache list below.
// The sources say url("/img/…") so Vite finds the files in public/; next to img/ the plain copy needs relative
// urls (an absolute /img/… would miss the /jahgenda/ prefix on GitHub Pages).
const STYLE_INDEX = path.resolve("src/styles/index.css");
export function plainStylesheet({ relativeUrls = true } = {}) {
  const imports = [...fs.readFileSync(STYLE_INDEX, "utf8").matchAll(/^@import "([^"]+)";/gm)].map(
    (m) => m[1],
  );
  const css = imports
    .map((rel) => fs.readFileSync(path.resolve(path.dirname(STYLE_INDEX), rel), "utf8"))
    .join("\n");
  return relativeUrls ? css.replace(/url\((["']?)\/img\//g, "url($1img/") : css;
}

const copyInto = (outDir, from, to, keep) => {
  const src = path.resolve(from);
  if (!fs.existsSync(src)) return;
  if (fs.statSync(src).isFile()) {
    fs.mkdirSync(path.dirname(path.join(outDir, to)), { recursive: true });
    fs.copyFileSync(src, path.join(outDir, to));
    return;
  }
  fs.mkdirSync(path.join(outDir, to), { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (!keep || keep(f)) fs.copyFileSync(path.join(src, f), path.join(outDir, to, f));
  }
};

function jahgendaStatic() {
  let outDir = "dist";
  return {
    name: "jahgenda-static",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    // Dev: /data/*.json straight from the repo (no-cache, as the page fetches it) and the design page's
    // style.css put together on every request; the design pages are plain files under the root, which Vite
    // serves by itself.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || "").split("?")[0];
        if (url === "/style.css") {
          res.setHeader("Content-Type", "text/css; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(plainStylesheet({ relativeUrls: false }));
          return;
        }
        if (!url.startsWith("/data/") || !url.endsWith(".json")) return next();
        const file = path.resolve("data", url.slice("/data/".length));
        if (!file.startsWith(path.resolve("data") + path.sep) || !fs.existsSync(file)) return next();
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        fs.createReadStream(file).pipe(res);
      });
    },
    // Build: copy the data and the static extras and write style.css (for design/logos.html) – before
    // vite-plugin-pwa globs dist/ for the shell, hence order "pre".
    closeBundle: {
      order: "pre",
      sequential: true,
      handler() {
        for (const [from, to, keep] of COPIES) copyInto(outDir, from, to, keep);
        fs.writeFileSync(path.join(outDir, "style.css"), plainStylesheet());
      },
    },
  };
}

// One manifest per language (story #48): the plugin writes the German manifest.webmanifest; this copies it
// as manifest.fr.webmanifest / manifest.en.webmanifest with the name, description and lang of that table.
// src/i18n/i18n.svelte.js points <link rel="manifest"> at the one of the page's language.
function jahgendaManifests() {
  let outDir = "dist";
  return {
    name: "jahgenda-manifests",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle: {
      order: "post",
      sequential: true,
      handler() {
        const base = path.join(outDir, "manifest.webmanifest");
        if (!fs.existsSync(base)) return;
        const manifest = JSON.parse(fs.readFileSync(base, "utf8"));
        for (const [lang, table, tag] of [
          ["fr", fr, "fr-CH"],
          ["en", en, "en-GB"],
        ]) {
          const out = {
            ...manifest,
            name: table["manifest.name"],
            description: table["manifest.description"],
            lang: tag,
          };
          fs.writeFileSync(path.join(outDir, `manifest.${lang}.webmanifest`), JSON.stringify(out));
        }
      },
    },
  };
}

// The first paint (#99): on a slow first visit the page stayed dark for 2–3 s – a linked stylesheet holds
// every paint back until it is in, and the header came with the bundle. index.html now carries a boot
// shell (#boot: the header, the filter line's room, the skeleton) and the build puts what it needs inline,
// so it paints as soon as index.html itself is in: the page's stylesheet (the same rules and cascade, one
// <style> per linked file in their order) and public/store.js (the shell reads the chosen language from
// jahStore). The Mischpult keeps its links. The inlined stylesheets leave the precache: nothing links
// them any more (the Mischpult is never precached). In dev the shell gets the plain stylesheet, which
// src/main.js drops once the app is in, so Vite's own styles and HMR stay exact.
// scripts/check_first_paint.py checks the built page (make check): nothing render-blocking, the size.
const INLINED = new Set();
function jahgendaBoot() {
  return {
    name: "jahgenda-boot",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (path.basename(ctx.filename) !== "index.html") return html;
        if (!ctx.bundle) {
          const css = plainStylesheet({ relativeUrls: false });
          return html.replace("</head>", `<style id="boot-dev-css">${css}</style></head>`);
        }
        html = html.replace(
          /<link rel="stylesheet"[^>]*? href="\.\/(assets\/[^"]+\.css)"[^>]*>/g,
          (tag, file) => {
            const asset = ctx.bundle[file];
            if (!asset || asset.type !== "asset")
              throw new Error(`jahgenda-boot: ${file} is not in the bundle`);
            // Inline, a url() is read from the page, not from assets/: ../img/… becomes img/….
            const css = String(asset.source).replace(/url\((["']?)\.\.\//g, "url($1");
            if (/url\((["']?)\.\//.test(css))
              throw new Error(`jahgenda-boot: ${file} has a url() next to it`);
            INLINED.add(file);
            return `<style>${css}</style>`;
          },
        );
        const store = fs.readFileSync(path.resolve("public/store.js"), "utf8");
        if (!html.includes('<script src="store.js"></script>')) throw new Error("jahgenda-boot: no store.js");
        return html.replace('<script src="store.js"></script>', () => `<script>${store}</script>`);
      },
    },
  };
}

// The privacy page (datenschutz.html): its text is src/privacy/texts.js, rendered into the page's two
// placeholders here – in the build and on the dev server alike (a change of the text needs a restart of
// `make dev`) –, so the page is plain HTML: readable without JS, precached below, offline too.
const PRIVACY_SLOTS = { "<!-- jahgenda:langs -->": renderLangs, "<!-- jahgenda:policy -->": renderPolicy };
function jahgendaPrivacy() {
  return {
    name: "jahgenda-privacy",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (path.basename(ctx.filename) !== "datenschutz.html") return html;
        for (const [slot, render] of Object.entries(PRIVACY_SLOTS)) {
          if (!html.includes(slot)) throw new Error(`datenschutz.html lacks ${slot}`);
          html = html.replace(slot, render);
        }
        return html;
      },
    },
  };
}

// The PWA (story #33 M7): vite-plugin-pwa writes manifest.webmanifest (and links it in index.html) and builds
// src/sw.js into dist/sw.js with the precache list of the shell injected (strategy injectManifest – the
// caching rules are our own: data network-first with a 4 s timeout, flags of the current shows, unpkg
// cache-first, tiles never). The registration, the «Neue Version» toast and the install sheet live in
// src/stores/pwa.svelte.js, src/stores/install.svelte.js and src/components/pwa/, so the plugin injects
// no register script.
const pwa = VitePWA({
  strategies: "injectManifest",
  srcDir: "src",
  filename: "sw.js",
  injectRegister: false,
  manifestFilename: "manifest.webmanifest",
  manifest: {
    // Name and description from the German message table (src/i18n/de.js); fr / en: jahgendaManifests().
    name: de["manifest.name"],
    short_name: "Jahgenda",
    description: de["manifest.description"],
    lang: "de-CH",
    id: "./",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#14110e",
    theme_color: "#14110e",
    icons: [
      { src: "img/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "img/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "img/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  },
  // The shell is exactly the list below (plus the manifest): no manifest icons beyond these, no data/
  // (network-first, its own cache), no canton flags (precached by the worker from data/shows.json).
  includeManifestIcons: false,
  injectManifest: {
    // (public/store.js is inline in index.html, jahgendaBoot above: not in the list.)
    globPatterns: [
      "index.html",
      "datenschutz.html", // the privacy page: linked from the Info sheet, readable offline (its CSS: assets/)
      "assets/**/*.{js,css}",
      "img/about.jpg",
      "img/logo/jahgenda.svg",
      "img/fonts/jahdisplay.woff2",
      "img/icons/icon-{192,512}.png",
    ],
    // The Mischpult is never precached: the worker's list is public and would advertise it (CLAUDE.md).
    globIgnores: ["sw.js", "data/**", "design/**", "mischpult.html", "assets/mischpult-*"],
    // The stylesheets that are inline in index.html (jahgendaBoot): no visitor loads them as files.
    manifestTransforms: [
      (entries) => ({ manifest: entries.filter((e) => !INLINED.has(e.url)), warnings: [] }),
    ],
  },
});

export default defineConfig({
  base: "./",
  publicDir: "public",
  plugins: [svelte(), jahgendaStatic(), jahgendaBoot(), jahgendaPrivacy(), pwa, jahgendaManifests()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Three pages: the agenda, the hidden owners' console (its chunks are named mischpult-*, which the
    // precache globs above leave out) and the privacy page (no script; its stylesheet only).
    rollupOptions: {
      input: { index: "index.html", mischpult: "mischpult.html", datenschutz: "datenschutz.html" },
    },
  },
  // 127.0.0.1, not "localhost" (which may bind IPv6 only): the e2e suite, smoke.sh and the screenshots all
  // talk to 127.0.0.1; *.localhost names still reach it (pwa.spec.js uses jah.localhost).
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
