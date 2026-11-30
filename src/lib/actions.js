/* The button actions of a row (§3.6): Kalender (.ics); Google, Tickets, Infos and SBB are plain links.
 * Ported from app.js runAction(); an action resolves to the feedback word the row flashes next to the icon
 * ("" = say nothing). The calendar, the map and the Meine-Shows store reuse them, so they live in src/lib
 * (no component code; stores never import components). Teilen and Link are cut (2026-11-30). */
import { icsFor } from "./index.js";
import { t } from "../i18n/core.js";

// The page link of a show: the short per-show hash (#k3f9zq) that .ics entries and Google links carry.
export const showUrl = (s) => `${location.origin}${location.pathname}#${s._short}`;

// Hand a text to the browser as a file download (an .ics for one show or for Meine Shows).
export function downloadIcs(text, name) {
  const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function saveIcs(s) {
  downloadIcs(icsFor(s, { url: showUrl(s) }), `${s.id}.ics`);
  return t("fb.saved");
}
