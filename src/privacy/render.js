/* The privacy page's body, rendered at build time (and by the dev server) into datenschutz.html: the
 * jahgenda-privacy plugin in vite.config.js puts renderLangs() and renderPolicy() where the page has
 * <!-- jahgenda:langs --> and <!-- jahgenda:policy -->. Static HTML, so the page reads without JS and
 * offline (the service worker precaches it, vite.config.js). One <article> per language (id de / fr / en,
 * its own lang): German shows by default, datenschutz.html#fr and #en the other two – a CSS :target switch
 * (src/privacy/privacy.css), no script. The app links the one of its language (src/lib/privacy.js).
 * Pure: tests/privacy.test.mjs runs it in node. */
import POLICY, { RESPONSIBLE, CONTACT, UPDATED } from "./texts.js";
import { INTL, LANG_NAMES } from "../i18n/core.js";
import { escape } from "../lib/text.js";

export const LANGS = ["de", "fr", "en"];

/** The responsible people in the language: «A und B», «A et B», «A and B». */
export const responsible = (lang) =>
  new Intl.ListFormat(INTL[lang], { type: "conjunction" }).format(RESPONSIBLE);

/** UPDATED in the language: «1. Dezember 2026», «1er décembre 2026», «1 December 2026». */
export function updated(lang) {
  const [y, m, d] = UPDATED.split("-").map(Number);
  const text = new Intl.DateTimeFormat(INTL[lang], { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(y, m - 1, d, 12),
  );
  return lang === "fr" ? text.replace(/^1 /, "1er ") : text;
}

const mail = `<a href="mailto:${CONTACT}">${CONTACT}</a>`;

// A link of the text: another site opens in a new tab (as everywhere in the app), mail and the site's own
// pages in place. Anything else is a typo and fails the build.
function link(href, label) {
  if (/^https:\/\//.test(href)) return `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
  if (/^(mailto:|\.\/|#)/.test(href)) return `<a href="${href}">${label}</a>`;
  throw new Error(`privacy: link «${href}» is neither https:, mailto:, ./ nor #`);
}

/** One block of text: escaped, then the links and the placeholders of texts.js. */
export function inline(text, lang) {
  const html = escape(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => link(href, label))
    .replace(/\{responsible\}/g, () => escape(responsible(lang)))
    .replace(/\{mail\}/g, mail)
    .replace(/\{date\}/g, () => escape(updated(lang)));
  const left = /\{\w+\}/.exec(html);
  if (left) throw new Error(`privacy (${lang}): unknown placeholder ${left[0]}`);
  return html;
}

const block = (b, lang) =>
  Array.isArray(b)
    ? `<ul>${b.map((li) => `<li>${inline(li, lang)}</li>`).join("")}</ul>`
    : `<p>${inline(b, lang)}</p>`;

/** The policy in one language: an <article> with its h1, the sections (h2), the date and the way back. */
export function renderArticle(lang) {
  const p = POLICY[lang];
  if (!p) throw new Error(`privacy: no text for «${lang}»`);
  const sections = p.sections
    .map((s) => `<section><h2>${escape(s.h)}</h2>${s.body.map((b) => block(b, lang)).join("")}</section>`)
    .join("\n");
  return [
    `<article class="pv" id="${lang}" lang="${INTL[lang]}" aria-labelledby="${lang}-title">`,
    `<h1 class="pv-title rule-tri" id="${lang}-title">${escape(p.title)}</h1>`,
    `<p class="pv-lead">${inline(p.lead, lang)}</p>`,
    sections,
    `<p class="pv-stand">${inline(p.updated, lang)}</p>`,
    `<p class="pv-back"><a href="${escape(p.home)}"><span aria-hidden="true">‹&nbsp;</span>${escape(p.back)}</a></p>`,
    `</article>`,
  ].join("\n");
}

/** The three articles, German first. */
export const renderPolicy = () => LANGS.map(renderArticle).join("\n");

/** The language links above the text: «Deutsch · Français · English», each in its own language. */
export const renderLangs = () =>
  `<nav class="pv-langs" aria-label="Sprache · Langue · Language">` +
  LANGS.map(
    (l) => `<a href="#${l}" lang="${INTL[l]}" hreflang="${l}" data-lang="${l}">${LANG_NAMES[l]}</a>`,
  ).join("") +
  `</nav>`;
