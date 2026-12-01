/* What the show sheet and the Mein-Plan cards do with one show (S8): «In meinen Kalender» and the show's own
 * link. An action resolves to the feedback word a toast says ("" = say nothing). Stores and components share
 * them, so they live in src/lib (no component code; stores never import components). The one «Teilen» is
 * src/lib/share.js. */
import { icsFor, icsFileUrl, iosDevice, appleDevice, gcalUrl } from "./index.js";
import { t } from "../i18n/core.js";

// The page link of a show: the short per-show hash (#k3f9zq) that .ics entries, Google links and «Teilen» carry.
export const showUrl = (s) => `${location.origin}${location.pathname}#${s._short}`;

// Hand a text to the browser as a file download (the .ics of one show).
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

// The .ics of one show. On an iPhone or iPad that is online it opens the show's own file, ics/<id>.ics
// (written at deploy by scripts/make_ics.py): Safari and the installed app hand a real text/calendar URL to
// the calendar sheet and the page stays where it was, while a blob download is unreliable in the installed
// app. Offline that URL would strand the installed app on an error page with no way back, so there – and on
// a Mac – the file is built here and downloaded as a blob.
export function saveIcs(s) {
  if (iosDevice(navigator) && navigator.onLine !== false) location.assign(icsFileUrl(s.id, location.href));
  else downloadIcs(icsFor(s, { url: showUrl(s) }), `${s.id}.ics`);
  return t("fb.saved");
}

// «In meinen Kalender» (PLAN §5.1, A14): an Apple device (iPhone, iPad, Mac) gets the .ics – the system
// calendar opens it –, every other device the «Add to Google Calendar» page. The Google way is a link (new
// tab): calendarHref() gives its address, "" on an Apple device, where the button calls addToCalendar().
export const calendarHref = (s) => (appleDevice(navigator) ? "" : gcalUrl(s, { url: showUrl(s) }));
export function addToCalendar(s) {
  const href = calendarHref(s);
  if (!href) return saveIcs(s);
  window.open(href, "_blank", "noopener");
  return "";
}
