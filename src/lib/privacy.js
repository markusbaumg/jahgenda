/* The privacy page (Datenschutz, 2026-12-01): datenschutz.html next to the agenda, built from src/privacy/
 * (static, precached, readable without JS). Its German text shows by default, #fr and #en the other two
 * (src/privacy/render.js), so the Info sheet and the list end link the one of the page's language. */
export const PRIVACY_PAGE = "datenschutz.html";

/** The privacy page in the language on screen: datenschutz.html, datenschutz.html#fr, datenschutz.html#en. */
export const privacyHref = (locale) =>
  locale === "fr" || locale === "en" ? `${PRIVACY_PAGE}#${locale}` : PRIVACY_PAGE;
