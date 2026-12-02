# Jahgenda

**All reggae, dub and ska shows in Switzerland in one place.**
A static site, kept up to date by AI agents, hosted on GitHub Pages.

[![Deploy](https://github.com/markusbaumg/jahgenda/actions/workflows/pages.yml/badge.svg)](https://github.com/markusbaumg/jahgenda/actions/workflows/pages.yml)
[![Scraper watchdog](https://github.com/markusbaumg/jahgenda/actions/workflows/watchdog.yml/badge.svg)](https://github.com/markusbaumg/jahgenda/actions/workflows/watchdog.yml)

**Live:** https://jahgenda.ch/ · **Board:** https://github.com/users/markusbaumg/projects/2

**Domain:** `jahgenda.ch` (registered 2026-11-30 at Hostpoint, DNS there too) is the GitHub Pages custom domain:
apex A/AAAA records → GitHub Pages, `www` CNAME → `markusbaumg.github.io`, verified on the account
(github.com/settings/pages). The domain is set in the repo's Pages settings – no `CNAME` file, since `pages.yml`
deploys through Actions. The old https://markusbaumg.github.io/jahgenda/ redirects to it. Page and feed links
are relative or built from `location`, so the build does not care which host serves it.
Two things do not move with the redirect, because a browser keeps them per address: a plan (or the old stars)
made on markusbaumg.github.io/jahgenda stays there and does not show on jahgenda.ch, and a phone that added the
app to its home screen from the old address may stay on an old build, October's or later (its service
worker cannot fetch an update through the redirect). The cure is to open https://jahgenda.ch in Safari (or Chrome), add the icon
again and delete the old one.
Mail: MX and SPF at Hostpoint point to ImprovMX (free plan), a catch-all with an `info` alias that forwards
info@jahgenda.ch (the contact address in the Info sheet); a test mail from outside arrived on 2026-11-30, Hostpoint auto-renew is on.

## What it is

Reggae shows in Switzerland are scattered over dozens of club websites, ticket shops and Facebook events.
Jahgenda collects them in one calm phone app (UI in German, French and English; docs in English). It is built
phone-first – most people use it installed on the home screen – and the desktop shows the same app in a
centred column:

- four tabs at the bottom: **Liste · Karte · Kalender · Mein Plan** (see [Views](#views)); About, the calendar
  feeds, the contact address and the language switch sit in the Info sheet («ⓘ Info» in the header)
- the list: month by month, a bold heading per day (HEUTE / MORGEN, «Dieses Wochenende»), every show a raised
  card (title, time · venue, town with the canton's coat of arms – decoration, not a control –, the acts);
  past shows drop out by themselves
- festivals as one multi-day entry (a card in the list, the line-up by day in its sheet, «Läuft» while it runs)
- one filter line **Suche · Wann · Wo · Was** (see [Filters](#filters)): Wann (Heute, Dieses Wochenende,
  Nächste 30 Tage, a month, a day in the Kalender), Wo (7 regions), Was (the event type – Konzert, Soundsystem
  & DJ, Party, Festival – and the style Reggae, Dub, Ska), a search over everything; a first visit shows
  **Konzert + Festival**, and the Wo and Was a visitor picks are remembered on that device
- a tap on a show opens its sheet with every action: Tickets, «＋ In meinen Plan», «In meinen Kalender»,
  «Infos beim Veranstalter», «Teilen» (the phone's share sheet, else the link is copied) and «Auf der Karte
  zeigen» (Back, or the «‹ Zurück zur Show» pill, brings the sheet back); a sold-out show's sheet
  leads with a red «Ausverkauft» plate instead of the green Tickets, the shop stays as a muted row
- «Mein Plan»: the shows you plan, as countdown cards in their own tab – stored only in this browser / app
  (see [Mein Plan](#mein-plan-personal-list))
- «In meinen Kalender» per show: on an iPhone, iPad or Mac the .ics – on an iPhone or iPad, online, the
  show's own file `ics/<id>.ics` (a blob download is unreliable in the installed app), offline and on a Mac the
  page builds the file itself –, everywhere else Google Calendar. The data has no end time, so an entry ends by a rule (#97): an
  all-night show – a start at 22:00 or later, `type` soundsystem or party, or the genre soundsystem (also
  without a type) – ends at 04:00 the next morning;
  a start after midnight (00:00–03:59) and every other show last 3 h; a show without a time is all-day. The
  page, the feeds and the per-show files share it (`src/lib/calendar.js`, `scripts/make_ics.py`)
- installable as an app on the phone (PWA: offline, own icon; see [Install on iPhone](#install-on-iphone)): on
  a phone the install sheet with the exact steps for that browser comes on the first visit – after the first
  plan or the first show sheet closed – and the «App» pill in the header opens it any time
- always the newest version without a reload button (#126, #130): a new version applies by itself on a page
  that a service worker already served – at once while nobody has touched the page since it loaded, else as soon
  as the app goes to the background (a page in use gets the «Neue Version» toast meanwhile); a version that
  arrives during a first visit waits for the next start, and at most one automatic reload per 30 s.
  «Neu laden» in the Info sheet looks for a new version by hand and otherwise just reloads (fresh data, same
  app); the shows themselves are fetched again when the app comes back after an hour
- subscribable calendar feeds: `webcal://jahgenda.ch/jahgenda.ics` (all shows) and
  `jahgenda-<canton>.ics` per canton — built by CI from `data/shows.json` on every deploy (`make ics`), together
  with one file per show, `ics/<id>.ics` (the same entry the page builds itself, with the show's `#<short>` link;
  never precached; a file that is gone or does not come leads back to the agenda – `public/404.html`, `src/sw.js`)
- no login, no ads, no tracking – the privacy page `datenschutz.html` (DE · FR · EN, linked from the Info sheet
  and the list end) says so in full ([Privacy](#privacy-datenschutz))

The data is researched daily by a Claude Code agent (see [Scraper](#scraper)). What counts as reggae is a
text file anyone can edit.

Made by Kusi & Seraina.

## Layout of the repo

```
index.html                             The page: the Vite entry (head, inline slogans, the top stripe, the boot shell #boot, mounts src/main.js). Built into dist/.
vite.config.js / package.json          Vite 6 + Svelte 5 build, pinned; the jahgenda-static plugin copies data/ and scraper/sources.json (for the Mischpult) and writes dist/style.css; jahgenda-boot puts the page's stylesheet and store.js inline in index.html (#99); vite-plugin-pwa writes sw.js + manifest.
src/styles/index.css                   The stylesheets in cascade order (imported by src/main.js; concatenated into dist/style.css for design/logos.html).
src/styles/tokens.css / base.css       Design tokens and the display face; reset, atmosphere, focus ring, stripes, column, skip links.
src/styles/links.css / motion.css      Link colours (late on purpose); motion, performance and the reduced-motion / contrast / forced-colours rules.
src/components/**/*.css                One stylesheet per part of the page, next to its components (header, filters, status, list, footer, info, tabbar, sheet, plan, toast, festival, views).
src/main.js / src/App.svelte           Mounts the page (and drops the boot shell in the same task), the shell of an app: skip links, header, tab bar, agenda, list end, sheets.
src/components/Header.svelte           Lockup (H1 «Jahgenda»), «App» pill (opens the install sheet), «ⓘ Info» (opens the Info sheet), tagline (spoken «Reggae, Dub, Ska, Schweiz») and one of the slogans per load.
src/components/TabBar.svelte           The tabs Liste · Karte · Kalender · Mein Plan, fixed at the bottom (safe area); a tab never adds a Back entry.
src/components/ShowList.svelte         Month sections: the month as an h2 on the tricolour rule (not sticky), read in normal case.
src/components/DayGroup.svelte         One <section class="day"> per date: the sticky day strip (h3: HEUTE / MORGEN, «Dieses Wochenende»), the rows as a list; a festival is a card of its own.
src/components/Row.svelte              One show: one <button> (title / [TYPE] time · venue, town, crest / acts / ›) that opens the show sheet; gold edge + ✓ when planned.
src/components/Toast.svelte            The note toast («In deinem Plan ✓ …», «Link kopiert», the link when copying failed), role=status; on the page and inside the show sheet.
src/components/Status.svelte           Loading skeleton, error state with retry, empty states.
src/components/ListEnd.svelte          The list end: «Das sind alle {n} Shows.», what the Art leaves out («Zeigen»), «Über Jahgenda · Kontakt ›» (opens the Info sheet), the stamp line.
src/components/info/InfoSheet.svelte   The Info sheet: install card or «Du nutzt die App ✓», «Über Jahgenda», feed links, contact mail, language switch, stamp.
src/components/SubscribeLinks.svelte   «Kalender abonnieren: Apple/Outlook · Google · Adresse kopieren» (the Info sheet, the feed of all shows).
src/components/festival/               The festival line-up in the show sheet (by day, «Tag offen», «Line-up folgt») and the card styles.
src/stores/agenda.svelte.js            The reactive store: shows + derived fields, genres, venues, filters, visible list, the stamp; the quiet reload after 1 h.
src/stores/filters.svelte.js           Filter UI state: which sheet is open, the tab (#view=), the words of the line (values, names, result line, status), the URL hash, the remembered Wo and Was.
src/components/filters/                The filter line «Suche · Wann · Wo · Was» (and the logo that moves over into it), the Wann / Wo / Was sheets, the result line, the empty state, the hidden-types offer (HiddenTypes.svelte), URL glue.
src/stores/reveal.svelte.js            Deep links #<short>: open the show sheet (the token leaves the address), the stale-link note.
src/components/list/                   The stale-link note (LinkNote) and the list styles.
src/stores/plan.svelte.js              Mein Plan: the plan (jahStore «marks», any value counts), plan / unplan / undo, pruning after a good load («marks.missing»), the first-plan toast.
src/components/plan/                   The Mein-Plan tab (PlanTab.svelte, section .plan-tab: countdown cards, «Entfernen», the empty state) and its styles.
src/components/mine/                   The undo toast after «Entfernen» (UndoToast.svelte).
src/stores/showsheet.svelte.js         The show sheet's state: which show is open; closing it is an install trigger.
src/components/sheet/ShowSheet.svelte  The show sheet: date line, title, venue, acts / line-up, Tickets (sold out: the «Ausverkauft» plate, the shop a muted row), «＋ In meinen Plan», «In meinen Kalender», «Infos beim Veranstalter», «Teilen», footnote.
src/stores/toast.svelte.js             The note toast's text (at least 6 s, paused while hovered or focused).
src/stores/views.svelte.js             The tabs (setTab: replaceState, the active tab scrolls to the top), <html data-tab>, Kalender's shows (no Wann), the venue sheet, «Auf der Karte zeigen» and the other steps from a sheet to a tab (stepTo, Back comes back).
src/stores/info.svelte.js              Whether the Info sheet is open («ⓘ Info», the list end).
src/components/views/                  Calendar (the date picker: scroll-snap months, a day or the month's rows), MapView (full height, Leaflet on demand, pins, clusters), StepBack («‹ Zurück» after a sheet led there).
src/components/sheet/                  The one sheet (Sheet.svelte + sheet.css): modal <dialog>, bottom sheet / centred dialog, ✕ · Esc · scrim · swipe · Back.
src/components/sheet/VenueSheet.svelte A map pin's venue sheet: the venue (or the venues of one house) with its rows; a row opens the show sheet on top.
src/stores/install.svelte.js           Install: when the sheet opens on its own (first plan, first show sheet closed; once per visit, again after 3 days), jahStore «install».
src/stores/history.js                  Back button (sheets and the steps a sheet leads to another tab; never tabs or filters) and scroll restoration.
src/stores/live.svelte.js              Live region: the copy buttons' feedback words (#feedback); the filter status is the result line's.
src/lib/index.js                       Pure helpers behind the link/file contract (short hashes, .ics, Google Calendar); tested in node.
src/lib/hash.js / text.js              … split by topic: hashes and the hash parser, text/date helpers.
src/lib/calendar.js                    … .ics / Google Calendar links, festival line-up text, the feed and per-show file URLs.
src/lib/dates.js / regions.js          … the formatters (in the page language) and calendar arithmetic; cantons, nearby towns, the 7 regions, town lines.
src/lib/search.js                      … the search: word starts, whole style words, folding (dots, «St.»), canton and region aliases.
src/lib/types.js                       … the event type of a show: its `type`, else the title rules (Konzert · Soundsystem & DJ · Party · Festival).
src/lib/stamp.js                       … the data stamp in plain words («Aktualisiert heute um 06:16», stale after 3 days, offline with its date).
src/lib/festival.js                    … festival rules: day count, calendar days, line-up by day / «Tag offen».
src/lib/show.js                        … a show's own facts: isSoldOut (#98), the type tag (soundsystem, party, festival), the acts preview («mit A, B +2»).
src/lib/plan.js                        … Mein Plan's pure rules: what counts as planned, the upcoming ones, the countdown, pruning (30 days past / missing).
src/lib/actions.js                     … the show link and «In meinen Kalender» (Apple: .ics – on an iPhone ics/<id>.ics –, else Google Calendar).
src/lib/install.js                     … the install platform (iPhone / iPad Safari, iOS 26, in-app, Android, desktop) and the stored timing rules.
src/lib/dom.js                         … the ids / classes the stores reach into (focus, scroll, the row a sheet returns to); a contract test checks components render them.
src/lib/share.js                       … copy to the clipboard (1 s timeout) and the one «Teilen» (navigator.share, else copy text + link); a test guards that nothing else shares.
src/lib/state-hash.js                  … the pure half of the filter store: the Wann ranges, the Art set and its defaults, the #q=…&wann=…&wo=…&art=…&stil=… hash, old links, the remembered Wo and Was.
src/lib/load.js                        … the one fetch helper (data/*.json paths, raw.githubusercontent.com) for the agenda and the Mischpult; takes the boot script's early requests.
src/lib/privacy.js                     … the privacy page's address in the page's language (datenschutz.html, #fr, #en).
src/lib/health.js / drops.js           … Mischpult: the watchdog verdict (mirrors check_freshness.py), the dropped-candidate dedupe
                                       and the «Gehört rein» issue link.
src/lib/markdown.js                    … minimal, escaping Markdown renderer for the repo files the Mischpult shows.
src/i18n/core.js                       Languages (see «Languages»): the locale, t(key, params) with plurals, the Intl date formatters.
src/i18n/i18n.svelte.js                … the runes store: first-visit choice, the switch (jahStore «lang»), <html lang> and the head.
src/i18n/de.js / fr.js / en.js         … the message tables: German is the source, French and English translate it.
src/components/LangSwitch.svelte       The DE · FR · EN switch in the Info sheet (44 px targets).
public/                                Static files, copied as they are into dist/ (img/, fonts, robots.txt, the pages below).
public/store.js                        Client storage abstraction (marks = Mein Plan, marks.missing, install, lang, filters = Wo and Was) — localStorage today, swappable later; drops old keys (view too). Inline in the built index.html.
src/sw.js                              Service worker source (vite-plugin-pwa injectManifest → dist/sw.js): shell precache, data network-first (4 s).
src/stores/pwa.svelte.js               PWA glue: worker registration, new versions applied by themselves (untouched page / background), the «Neue Version» state and «Neu laden» (Info); the manifest is in vite.config.js.
src/components/pwa/UpdateToast.svelte  The «Neue Version von Jahgenda · Aktualisieren» toast.
src/components/pwa/InstallSheet.svelte The install sheet (steps per platform, spoken icon names) and its «Jederzeit wieder» toast.
mischpult.html                         The Mischpult, the owners' console (second Vite entry, hidden, noindex): Status, Läufe,
                                       Aussortiert, Quellen & Venues, Prompt & Regeln, Genres – tabs by hash (#status …).
src/mischpult/main.js                  Its entry: mounts Mischpult.svelte, imports style.css (tokens) + mischpult.css (its own).
src/mischpult/Mischpult.svelte         The tab shell (WAI-ARIA tablist, hash routing, old anchors) and the data loading.
src/mischpult/sections/                One component per tab (Status, Runs, Dropped, Sources, Prompt, Genres).
src/mischpult/format.js                de-CH stamps, «vor 3 h», runner / skill / source-status wording.
datenschutz.html                       The privacy page (third Vite entry, no script, precached): head, lockup, language links; the text is filled in at build.
src/privacy/texts.js                   Its text in DE · FR · EN (German the source), the names of the two people responsible, the contact, the date.
src/privacy/render.js                  … rendered into datenschutz.html by vite.config.js (jahgenda-privacy): one <article> per language, escaped.
src/privacy/privacy.css                Its stylesheet: the agenda's tokens and base, the CSS :target language switch.
public/log.html                        Redirect to mischpult.html#laeufe (the scraper log moved into the Mischpult).
public/review.html                     Redirect to mischpult.html#aussortiert (the dropped candidates moved there too).
public/404.html                        What GitHub Pages serves for a missing address; a gone ics/<id>.ics goes straight back to the agenda.
public/img/fonts/jahdisplay.woff2      Display face (Anton subset, OFL): wordmark, day numbers, month heads.
dist/                                  The build (gitignored): what `make build` writes and GitHub Pages serves.
data/shows.json                        The shows. Written by the scraper.
data/venues.json                       Venue database: coordinates, canton, programme URL, scrape flag, scraper notes.
data/venues.web.json                   Derived by format_data.py: the venues trimmed to city, lat, lon, url. The page reads only url (agenda.venueSites), which no component has shown since S8 (#88).
data/genres.json                       Allowed genre slugs with labels and style family (Reggae · Dub · Ska), in filter display order. Single source of truth.
data/types.json                        Allowed event types of the optional show field `type` (concert, soundsystem, party, festival), same shape.
data/artists.json                      Genre cache per act (Wikipedia / band website).
data/runs.json                         One entry per scraper run (counts, failed sources, dropped candidates).
data/slogans.json                      Taglines (stickers; the same list is inline in index.html for the header).
data/status.json                       Heartbeat of the last run (ok, at, counts). Written by every skill run.
scraper/criteria.md                    What counts as reggae? Nearby places abroad.
scraper/bands.md                       Which bands are in, which are out, suggestions to review. Hand-curated.
scraper/sources.json                   Agenda sites, festivals, nearby regions, search queries.
scraper/routines.md                    Setup spec of the two cloud routines for any Claude account: GitHub access, environment, prompts, checks.
.claude/skills/scrape-shows/           The scraper itself: a Claude Code skill (a prompt), not code.
.claude/skills/harvest-bands/          Collects acts from festival line-ups as suggestions for bands.md.
scripts/validate_shows.py              Validates data/*.json. Runs in CI and at the end of every scraper run.
scripts/format_data.py                 Canonical formatting of data/*.json (small diffs); writes data/venues.web.json.
scripts/check_freshness.py             Watchdog: data stale or last run failed → GitHub issue `scraper-failed`.
scripts/check_venues.py                Re-checks venue coordinates against OpenStreetMap (make venues-check).
scripts/smoke.sh                       Loads the built pages (dist/) in headless Chrome, fails on JS errors (make check).
scripts/check_first_paint.py           First-paint budget of dist/index.html (make check): nothing render-blocking, the boot shell, ≤ 24 KB gzipped.
scripts/make_icons.sh                  Renders the PWA icons from public/img/logo/jahgenda.svg.
scripts/make_ics.py                    Builds the subscribable calendar feeds (jahgenda.ics + one per region) and one file per show (ics/<id>.ics) before deploy.
scripts/make_stickers.py               Renders the promo stickers in design/stickers/ (make stickers).
scripts/check_links.py                 Dead-link check of show/ticket/venue links, run by hand (404/410/DNS only; bot walls ignored).
scripts/ghapi.py                       Used by check_freshness.py: repo/token env, ISO timestamp parser, GitHub REST call.
scripts/launchd/                       Local fallback job for the daily scrape (macOS launchd).
scripts/scrape_if_stale.sh             Mac fallback: scrapes only when the last scrape-shows run is > 12 h old (launchd).
tests/                                 Unit tests (python3 -m unittest, node --test for src/lib).
e2e/                                   End-to-end tests in a real browser (Playwright against vite preview; make e2e).
e2e/live/                              Post-deploy smoke against https://jahgenda.ch (secure context, worker, offline reload; make smoke-live).
design/                                Logo variants, festival spec, other design documents (the HTML pages are copied into dist/design).
.github/workflows/pages.yml            After CI passed `make ci` for a push to main: validates data, builds dist/ (vite, service worker with the injected shell list, .ics feeds and per-show files), deploys (up to 3 tries, for GitHub hiccups).
.github/workflows/validate.yml         CI: `make ci` (lint, validate, test, build, smoke, format check) + e2e job on pushes to main and PRs.
.github/workflows/watchdog.yml         Freshness check 3× a day → the `scraper-failed` issue (the alert).
Makefile                               Everything you can run: `make` shows the help.
```

### Filters

One calm, sticky line: **🔍 Suche · Wann ▾ · Wo ▾ · Was ▾** (PLAN §3.1, story S9). «Suche» opens a
full-width field in place («Abbrechen» puts back what was there; Enter closes the keyboard). The other three
open a sheet each (the one `Sheet.svelte`: ✕, Esc, scrim, swipe, Back); a set control turns gold, shows a
short value that ellipsizes («Wochenende», «Bern & …») and is named «Wann: Wochenende» for screen readers.

- **Wann** — Alle kommenden Shows · Heute · Dieses Wochenende (Mo–Do the coming Fr–So, from Friday on today
  to Sunday) · Nächste 30 Tage («bis Di 29. Dez.») · a month (chips for the months with shows), and
  «Bestimmter Tag? Im Kalender wählen ›», which switches to the Kalender tab. One tap chooses and closes.
  The control shows the word the visitor picked: on a Sunday «Wochenende» is that Sunday alone, the same
  day as «Heute», and still reads «Wochenende» (decided in S9 for the case raised in #85).
- **Wo** — Ganze Schweiz or one of 7 regions (`src/lib/regions.js`): Zürich · Bern & Solothurn · Basel &
  Aargau · Zentralschweiz · Ostschweiz · Romandie · Tessin, each with a muted line of its busiest towns. The
  places abroad of `scraper/criteria.md` join their neighbour region. A region without a show is dimmed,
  never hidden. There is no distance or train feature (cut on 2026-11-30): the page never asks for the
  position (`tests/no-geo.test.mjs` and `e2e/tests/no-geo.spec.js` guard this).
- **Was** — Art: Konzert · Soundsystem & DJ · Party · Festival (`src/lib/types.js`: the show's `type`, else
  its title), several at once («mehrere möglich»: a type chip goes in or out, «Alle» is every type, and so are
  none or all four), and Stil: Reggae · Dub · Ska (the families of `data/genres.json`), one at a time. A chip
  applies at once; the gold «81 Shows anzeigen» closes the sheet. The control names the set: «Konzert ·
  Festival», «Ohne Party» for three of four, «Konzert · Ska» with a style. It ellipsizes where the line is
  short: at 100 % text «Konzert · Festival» fits from 390 px in German, 412 px in French and 430 px in
  English, so many phones show «Konzert · Fes…» («Concert · F…», at 320 px in English just «C…»); the
  result line under it always names the set in full.
- **Suche** — word starts over title, venue, town, canton, region and acts; a style word must be whole
  («ska» finds the ska shows, not «Skarra Mucci»); dots, «St.» / «Sankt», accents and the spoken short
  names fold (O.B.F = obf, Züri = Zürich); regions in DE / FR / EN («romandy», «Tessin»).

**The logo moves over** (owner, 2026-12-01, dictated: «when scrolled down, show the jahgenda logo on the
right, so it moves over»). Once the header's lockup has left the screen (an IntersectionObserver on it; in
the installed app, behind the status bar counts as gone), Jahgenda slides in at the line's right end with a
fade (200 ms; under reduced motion it just appears) and goes the same way when the lockup comes back. It is
a button, «Jahgenda – nach oben» (fr «… haut de page», en «… back to the top»; the name starts with the
wordmark it shows): back to the top, smooth unless reduced motion, the focus on the header's logo link. The
chips come first: the logo is out of the flow, so no chip ever moves, shrinks or wraps for it and «Suche»
keeps its word; it takes only the room right of the last chip, on that chip's row (`room()` in
`FilterBar.svelte`, measured on every resize like `fit()`) – the mark and JAHGENDA in the header's face and
colours where 16 px of air are left beside them, else the mark alone (8 px), else nothing. On macOS fonts at
100 % text: a desktop shows the lockup (the mark alone next to a long search term), a 430 px phone the mark,
a 320–390 px phone nothing with the default «Konzert · Festival» (it fills the line; with Was = «Alle» the
mark comes from 390 px in German); at 200 % text it sits on the last row, next to a Was of its own. Hidden
while the search field is open and on Karte (no header there, nothing to scroll); the line is not on Mein
Plan. Hidden it is inert – no tab stop, nothing for a screen reader, no clicks –, and a focused logo stays
until the focus leaves it (Tab onto a control of the stuck bar can scroll the page back under the header).

**What a page starts with** (owner, 2026-12-01). A first visit shows **Konzert + Festival**: Soundsystem &
DJ and Party are left out, and said so – the Was control reads «Konzert · Festival», the result line «86 Shows
· Konzert · Festival», and where the list ends (and in the empty state) one quiet line offers the rest: «25
weitere Shows: Soundsystem & DJ, Party · Zeigen» («Zeigen» = «Alle» in Art, the focus on «Was»); the count
above it then reads «Das sind alle 86 Shows dieser Auswahl.», not «Das sind alle 86 Shows.». **Wo and
Was are remembered** in jahStore `filters` (`{ v: 1, wo, art: [...], stil }`, `public/store.js`), written only
when the visitor changes Wo or Was; **Suche, Wann and the tab are not** (a «Heute» of last week is wrong
today; the app opens on Liste). A filter link shows exactly what it names and never writes the memory; an
address with no filter in it – the plain one, the installed app's start, a show link, `#view=map` – takes the
memory, else the defaults. Junk or another version in storage reads as nothing remembered. A remembered or
linked style is checked against `data/genres.json` once the data is in; until then it is kept as it is, so
the line names it from the first paint and a Wo or Art change made while the shows load keeps it.

While a filter is set – the default Art counts – one line under it reads «3 Shows · Fr 4.–So 6. Dez. · Bern &
Solothurn · Konzert · Festival · Zurücksetzen»; «Zurücksetzen» (not there at the defaults) goes back to the
defaults, clears Suche and Wann, forgets the remembered Wo and Was, and puts the focus on «Wann». A hidden
status speaks each change. When nothing matches: «Nichts gefunden für …», «Filter zurücksetzen» (or «Suche
löschen» for a search alone) and the next show under every filter but Wann. The filters live in the URL hash
(`#q=…&wann=weekend&wo=bern&art=concert,festival&stil=ska`, written with replaceState), so a filtered view
survives a reload. The hash always names the Art – `art=concert,festival` for the defaults, `art=all` for
every type – so a link shows the same to everyone, whatever they remember. Old links keep their meaning: one
without `art=` is every type (as it always was), a single `art=concert` a set of one, and `g=`, `f=`, canton
lists `wo=GE,VD`, `wann=7`, month lists, `r=`, `past=` are rewritten once (PLAN §6). Links: `#<short hash>` (a
show), `#view=calendar|map|plan` and an old list link `#m=…` / `#mine=…` — combinable with `&`, parsed by one
`parseHash()`; a stale show link says that the show is gone instead of silently showing everything, an old list
link is stripped from the address bar without a word (sharing is cut, 2026-11-30).

The list itself is time-aware: inside a month the shows are grouped by day (one heading per day), today and
tomorrow carry a red HEUTE / MORGEN pill (only while the data is fresher than 48 h), the Fr–So of the coming
weekend have a red weekday and «Dieses Wochenende» on their heading. Past shows never show in the list, the
Kalender or the map (a running festival is not past); a show link to one that is over opens its sheet with
«vorbei» in the date line.

**The look of the list** (owner, 2026-12-01, right after the redesign release: «the days need more space in
the vertical direction», «It looks too packed in the vertical direction», «It's too flat somehow: the shows and
the dividers»): three steps, month > day > show. The month (DEZEMBER, display face, 33 px) sits on the
tricolour rule; a day is a bold 15 px caps heading with a small red-gold-green bar – the weekday muted, red
on Fr–So, the date cream – that sticks under the filter line and fades out at its foot; every show is a
raised card (`--surface`, 12 px radius, `--sh-card`) on the month rule's 16 px edge, 8 px from the next,
with about 24 px of air before the next day's heading. No divider lines. Hover lightens a card, a press
sinks it (gold-lit, a little smaller; iOS gets it through an empty touch listener), the focus ring goes round
it, a planned show has a full-height gold edge, a past one is a flat outline. The crest sticks to the town's
last word, so it never drops onto a line of its own. The festival card, the Kalender rows, the venue sheet
(one step lighter), the loading skeleton and the Mein Plan cards share the card. Chosen from three judged
variants (cards; one plate per day; a date rail) in `src/components/list/list.css`.

**Festivals** (`design/festival-spec.md` for the data, `src/components/festival/` for the page): a show with
`end_date` is one range entry – a card of its own with a tricolour top edge, in its start month only, its
heading the range («FR 16.–SO 18. JULI», «LÄUFT» while it runs, read as «Läuft, Freitag … bis Sonntag …»). The
row shows the acts preview like any show; the sheet has the line-up by day from `days` («Tag offen» for acts
without one, «Line-up folgt» while there are none). «Festival» is one of the four Art types in Was (a show
with `end_date` is always one); the Kalender marks every day it runs (a running one from today), «In meinen
Kalender» and the feeds span the whole range, and its map pin has the gold festival centre.

### Views

The filtered shows are available as the tabs **Liste**, **Karte** and **Kalender**, next to **Mein Plan** (the
tab bar at the bottom, always on screen; the app always opens on Liste, a tab is only kept in the hash
`#view=map|calendar|plan` and never adds a Back entry; tapping the active tab scrolls to the top). About,
the calendar feeds, the contact address and the language switch sit in the Info sheet («ⓘ Info» in the header,
«Über Jahgenda · Kontakt ›» at the list end). **Kalender** is a date picker (PLAN §5.5, story S10): a Mo–So
grid of 44 px days per month – a gold dot on a day with shows, Sa / So in red, a ring on today, past days muted
and not focusable – with the months side by side in a horizontal scroll-snap track (the swipe is the
browser's own; ‹ › and ←/→ too). It opens on the month of the next show; Search, Wo and Was apply, Wann does
not (a Wann set on Liste is ignored there – in the result line and its count too – and still set back on
Liste). Under the grid: the stale / offline
line, then the month's rows, or a tapped day's («Sa 12. Dez. · 5 Shows · ✕ Ganzer Monat»); an empty month
says so and offers the next show. **Karte** has no header: the map fills the room between the filter line
and the tab bar, so the page never scrolls under it. It loads Leaflet 1.9.4 and OpenStreetMap tiles on first
open only – offline «Die Karte braucht Internet. Die Liste geht auch offline.» with [Zur Liste] –, is fitted
to the filtered pins (max zoom 12) and shows one striped pin per venue (gold centre = festival, star = in Mein
Plan); a pin opens the venue sheet with that venue's rows, a row the show sheet on top. «Auf der Karte
zeigen» in a show sheet opens Karte on that venue, with its pin even when the filters leave the show out (a
Kalender row under a Liste Wann, a Mein Plan card). Nothing jumps between tabs. A sheet that leads to another
tab – «Auf der Karte zeigen» to Karte, the Wann sheet's «Bestimmter Tag?» to Kalender – is a step, not a tab
switch: Back (Android Back, the iPhone's edge swipe) or the «‹ Zurück zur Show» / «‹ Zurück» pill on that tab
(the installed app's only way back) comes back to where the visitor was – the tab under the sheet, the same row
at the same height, the calendar's month and day, that sheet open again –, the next Back closes the sheet and
the one after leaves (`src/stores/history.js`, `views.stepTo`). A tab tap on the way is the visitor's own
move: the pill goes.

**Motion and performance** (`design/ui-revamp.md` §4, `src/styles/motion.css`): every duration is a token
(`--t-1` … `--t-4`, `--ease-tape`, `--ease-skank`, `--stagger`), all set to 0 ms under
`prefers-reduced-motion` – the top stripe draws in once on load, the first ten rows enter staggered after a
filter change (inside a view transition of the list alone where the browser has one, else an opacity dip), a
pressed card sinks a little, the sheets slide up with the skank ease and can be swiped down. Month sections
use `content-visibility: auto` (all but the last, so the list end sits under real cards); the
canton coats of arms are svgo-optimised and the service worker precaches only the ones that occur in
`data/shows.json`; the display face is a 9 KB self-hosted subset, preloaded. `prefers-contrast: more` and
`forced-colors` get their own rules, and at 200 % zoom (viewports under 500 px high) the bar unsticks.

## Scraper

The scraper is not a classic program but a **Claude Code skill**: `/scrape-shows`. It describes step by
step how the agent reads the sources, decides what is reggae, looks up genres, logs the run, validates
the result and commits it.

```
            ┌──────────────────────────┐
  daily  →  │ Claude Code routine      │  (cloud, runs on the personal Claude subscription)
  06:00     │ prompt: "/scrape-shows"  │
            └────────────┬─────────────┘
                         │ clones the repo
                         ▼
            ┌──────────────────────────┐     scraper/bands.md      (who is in? – beats everything)
            │ skill scrape-shows       │ ◄── scraper/criteria.md   (what counts? nearby?)
            │  1 read sources          │ ◄── scraper/sources.json  (where to look?)
            │  2 bands + criteria      │ ◄── data/venues.json      (venues, coordinates)
            │  3 look up genres        │ ◄── data/artists.json     (genre cache)
            │  4 merge + write         │ ──► Wikipedia / band websites
            │  5 log + validate        │ ──► scripts/validate_shows.py
            └────────────┬─────────────┘
                         │ git push main
                         ▼
            ┌──────────────────────────┐
            │ CI, then Pages workflow  │ make check green → validates again, deploys
            └──────────────────────────┘

  monthly ──► skill harvest-bands: festival line-ups (Summerjam, Reeds, Lakesplash, …)
              → new acts as "Suggestions" in bands.md + a GitHub issue to review them
```

Why this way?

- **Subscription instead of API.** Routines run as Claude Code sessions on the personal Claude plan; no
  API bill.
- **Prompt instead of parser.** Club websites change their layout all the time. An agent that reads a
  page like a human does not break on every redesign.
- **Criteria as text.** `scraper/criteria.md` is part of the prompt. Changing the definition of "reggae"
  means editing a text file.
- **Bands chosen by hand.** `scraper/bands.md` has three lists: _Included_, _Excluded_, _Suggestions_.
  Included always counts; Excluded never makes it into the agenda. The harvester only fills Suggestions;
  humans move the lines.
- **Genre cache.** Each act is looked up on Wikipedia / its website at most every 180 days; the result
  lives in `data/artists.json`. Hand corrections get `"source": "manual"` and are never touched again.
- **Nothing unvalidated goes live.** The validator runs at the end of every scraper run (strict) and
  again before the deploy (`--allow-past`, so a push on a day without a run does not fail on yesterday's
  shows). If it fails, the old page stays online.
- **No invented shows.** Every scraped show needs a `source_url` – the page where the agent found it –
  and a venue in `data/venues.json` so it has coordinates. The validator enforces both.
- **Nearby counts.** Konstanz, Lörrach, Annemasse, Como, Bregenz & co. (list in `criteria.md`) are searched
  too and shown with a country flag instead of a coat of arms.

### Routines (run on the Claude subscription)

The routines do not live in the repo but at https://claude.ai/code/routines of the account that runs them (Kusi's
personal account since 2026-11-30). **[scraper/routines.md](scraper/routines.md) is their full spec**: fields,
verbatim prompts, GitHub access, environment (network access = Full, no secrets), no connectors, a push check,
and how to move them to another account (e.g. the amaise team account) without running them twice.

| Routine          | Schedule (Europe/Zurich, winter) | Prompt           |
| ---------------- | -------------------------------- | ---------------- |
| Jahgenda – Shows | daily 06:07                      | `/scrape-shows`  |
| Jahgenda – Bands | monthly, 1st at 07:00            | `/harvest-bands` |

The cron is in UTC (`7 5 * * *`, `0 6 1 * *`), so in summer they run an hour later. They have no
connectors attached on purpose: the runs read untrusted web pages.

**Local fallback:** `make cron-install` installs a launchd job that runs `scripts/scrape_if_stale.sh` on this Mac
every day at 08:40: it scrapes only when no scrape-shows run landed in the last 12 h, so it never doubles a
cloud run, also in summer when the cloud run starts at 07:07 (logs in `~/Library/Logs/jahgenda/`);
`make cron-uninstall` removes it.

### Monitoring: how we know it ran

- **Heartbeat:** every run overwrites `data/status.json` (`ok`, `at`, counts, error) and prepends an entry to
  `data/runs.json`; the scraper commits even when nothing changed, and commits `ok: false` on failure.
  `scripts/validate_shows.py` checks the shape of `status.json` like that of the other data files, so a
  malformed heartbeat cannot be committed and silently blind the watchdog.
- **Watchdog:** `.github/workflows/watchdog.yml` runs daily at 08:17 Zurich (after the routine), 14:17 and 20:17 (GitHub sometimes skips a scheduled fire) and executes
  `scripts/check_freshness.py`: if the newest scrape-shows timestamp (status.json while it holds the
  scrape-shows heartbeat, the newest scrape-shows run, shows.json `updated` – a harvest-bands run or a hand
  correction with runner `manual` does not count) is older than 30 h, the newest scrape-shows run reported
  failure (`ok: false` in status.json or in its runs.json entry), or shows.json is empty, it opens one issue
  labelled `scraper-failed` that @-mentions the owner. **The issue is the alert, and it notifies once per
  problem:** while the scraper stays unhealthy, later checks rewrite the issue's text in place with the latest
  status, time and links (an edit sends no notification: no comment, no second mention); when healthy again
  the watchdog posts one short comment without a mention and closes the issue. The workflow run stays green
  once the issue is in sync, also while the scraper is unhealthy (a red run would mail a «workflow failed»
  for every check on top); it turns red only when the watchdog itself is broken – GitHub could not be
  reached, or the issue could not be opened, updated or closed. So the watchdog badge above says «the
  watchdog works», not «the scraper is fine». `make watchdog` runs the same check locally without touching
  GitHub; there the exit code is the verdict (1 when unhealthy).
- **Where to look:** the `scraper-failed` issue, the Mischpult (below), the watchdog badge (the watchdog
  itself), and the routine's own run log at https://claude.ai/code/routines.
- **Mischpult (the owners' console, hidden):** https://jahgenda.ch/mischpult.html is one
  Svelte page (second Vite entry, `src/mischpult/`) with six tabs, each reachable by hash: **Status** (`#status`:
  the heartbeat, the watchdog verdict mirrored from `check_freshness.py` – red when the data is older than 30 h or
  the last run said `ok: false` – the data stamp, links to the routines and the `scraper-failed` issues),
  **Läufe** (`#laeufe`: every run of `runs.json`, collapsible, with the per-source table), **Aussortiert**
  (`#aussortiert`), **Quellen & Venues** (`#quellen`), **Prompt & Regeln** (`#prompt`: SKILL.md, criteria.md,
  bands.md and sources.json read from raw.githubusercontent.com) and **Genres** (`#genres`: data/genres.json with
  the style families, then the event types of data/types.json). `log.html` and
  `review.html` are redirects to `#laeufe` / `#aussortiert`, so old links and issues still land. The console is
  not linked from any public page, carries `noindex` (and `no-referrer`), is never precached by the service
  worker, and is deliberately _not_ listed in `robots.txt` (a `Disallow` line would advertise the URL to
  scanners). The name is Swiss German for «mixing desk» — we avoid `admin`, the first path every automated
  scanner tries. Rename = move the entry and update `vite.config.js` (input, globIgnores), `scripts/smoke.sh`,
  the redirects, `tests/test_contract.py`, this section and CLAUDE.md.
- **Quality (false positives/negatives):** the Mischpult's «Aussortiert» tab lists every candidate the scraper
  looked at and dropped, with date, venue, source link and reason – once per candidate, deduped across runs
  (`src/lib/drops.js`; «Jeden Lauf einzeln zeigen» lists every run); «Gehört rein» opens a prefilled GitHub
  issue. Dead show/ticket/venue links (404/410/unknown host) are checked by hand with
  `python3 scripts/check_links.py`. There is no weekly quality issue any more (owner decision 2026-11-30).
  Details and alternatives (ntfy/Telegram) in `design/monitoring-plan.md`.

### When a run fails

- **Nothing breaks.** A failed run commits nothing; the page keeps showing the last good state
  («Aktualisiert vor 2 Tagen» at the list end; after three days «Zuletzt aktualisiert am 26. Nov. – manches ist
  vielleicht nicht mehr aktuell», also above the list). The browser hides past shows anyway.
- **Where to look:** https://claude.ai/code/routines → routine → last run → log. Or the Mischpult's «Läufe» tab
  (`mischpult.html#laeufe`) if the run got as far as writing `data/runs.json`.
- **Usual causes:** a source blocks (listed in the log under "Nicht erreichbar" – adjust or remove it in
  `sources.json` / `venues.json`), the validator fails (the message names file and field), the
  subscription limit is reached (the next run catches up), network access of the environment not Full.
- **Catch up by hand:** `make scrape` (or `claude` in the repo and type `/scrape-shows`).

### Running the scraper by hand

```sh
make scrape       # update shows (Claude Code, subscription)
make harvest      # suggest bands from festival line-ups
```

### Changing the scraper

| I want to …                              | File                                                          |
| ---------------------------------------- | ------------------------------------------------------------- |
| change what counts as reggae             | `scraper/criteria.md`                                         |
| include or exclude a band for good       | `scraper/bands.md`                                            |
| add an agenda site or a festival         | `scraper/sources.json`                                        |
| add a venue / fix coordinates / crawl it | `data/venues.json` (`make venues-check` verifies coordinates) |
| correct a wrong genre for an act         | `data/artists.json` (`"source": "manual"`)                    |
| change how the scraper works             | `.claude/skills/scrape-shows/SKILL.md`                        |
| add a check for the data                 | `scripts/validate_shows.py` + `tests/`                        |

## Data format

`data/shows.json`:

```json
{
  "updated": "2026-10-13T06:12:00+02:00",
  "source": "scraper",
  "shows": [
    {
      "id": "2026-10-16-alpine-dub-collective-bern",
      "date": "2026-10-16",
      "time": "20:30",
      "title": "Alpine Dub Collective + Support",
      "acts": ["Alpine Dub Collective", "Mista Sanchez"],
      "venue": "Dachstock",
      "city": "Bern",
      "canton": "BE",
      "url": "https://www.dachstock.ch/…",
      "tickets": "https://www.petzi.ch/…",
      "source_url": "https://www.dachstock.ch/events",
      "lat": 46.953,
      "lon": 7.4407,
      "type": "concert",
      "genres": ["dub", "reggae"]
    }
  ]
}
```

| Field        | Required      | Meaning                                                                              |
| ------------ | ------------- | ------------------------------------------------------------------------------------ |
| `id`         | yes           | Stable: `date-slug-city`                                                             |
| `date`       | yes           | `YYYY-MM-DD`, local date                                                             |
| `time`       | no            | `HH:MM`, the door time when the page names one, else the start time                  |
| `title`      | yes           | Act(s) / event name                                                                  |
| `acts`       | no            | Acts separately, headliner first                                                     |
| `venue`      | yes           | Must exist in `data/venues.json`                                                     |
| `city`       | yes           | Town                                                                                 |
| `canton`     | yes           | Canton code (`ZH`) or country code `D`, `F`, `I`, `A`, `FL` for nearby places abroad |
| `url`        | no            | Event page                                                                           |
| `tickets`    | no            | Ticket shop link                                                                     |
| `sold_out`   | no            | `true` when the ticket or event page says sold out; absent = on sale, never `false`  |
| `source_url` | for `scraper` | Page where the show was found                                                        |
| `lat`, `lon` | no            | Coordinates (from the venue), both or none                                           |
| `type`       | no            | Event type, one slug from `data/types.json`; with `end_date` only `festival`         |
| `genres`     | no            | Max. 3 slugs from `data/genres.json`                                                 |

`source` is `mock` (sample data, the page shows a notice) or `scraper`.

`type` is optional and never backfilled: the scraper sets it only when the event page says so and only on a
show that has none. A human may set it by hand (a sound night with live MCs, a party billed as a concert); the
scraper never changes or removes an existing `type`. A show without it stays valid – the page derives the type
from the title. A range entry (`end_date`) can only be a `festival`.

`sold_out` is optional and only ever `true`: the scraper sets it when the show's ticket or event page says
sold out («ausverkauft», «complet», «sold out») and drops the field once that page sells tickets again; a
run that did not open either page leaves it as it is. The word never goes into the `title`. The page then
says «Ausverkauft» / «Complet» / «Sold out» in the row, and the ticket shop stays
reachable (waiting lists, resale) but is no longer the green call to action: the show sheet has no green
button at all – a red «Ausverkauft» plate stands where Tickets (or «Infos ↗») would be, the shop is the
first, muted link row «Ticketseite · Vielleicht mit Warteliste ↗», the organiser's page a row as usual –,
a Mein-Plan card shows the same plate above its Tickets (or Infos) button, which stays but is not green.
«Letzte Tickets» / «low tickets» is not sold out.

`data/genres.json` (human-owned, Seraina's list): `{ "note": "…", "genres": [ { "slug": "dancehall", "label":
"Dancehall", "family": "reggae", "maps": "dancehall, ragga, bashment" } ] }` – the order is the filter order,
`maps` tells the scraper what the slug covers. `family` groups the genres into the styles Reggae · Dub · Ska: a
family is a genre whose own family is itself (`reggae`, `dub`, `ska`), every other genre names one, and only
`festival` (a format, not a style) has none. The validator enforces all of it.

`data/types.json` (human-owned, the same shape): `{ "note": "…", "types": [ { "slug": "soundsystem", "label":
"Soundsystem & DJ", "maps": "sound-system session, selecta, DJ set, sound clash" } ] }` with the four types
`concert` (Konzert), `soundsystem` (Soundsystem & DJ), `party` (Party) and `festival` (Festival), in filter
order. The feeds (`make_ics.py`) add a show's `type` to its `CATEGORIES`; a `soundsystem` or `party` show's
calendar entry runs to 04:00 the next morning (#97), as does one with the genre `soundsystem`.

`data/venues.json`: `{ "venues": { "Dachstock": { "city": "Bern", "canton": "BE", "lat": 46.953, "lon": 7.4407,
"url": "https://www.dachstock.ch/events", "scrape": true, "checked": "2026-10-15", "hint": "…" } } }` –
`scrape: true` means the scraper reads this venue's programme on every run; `hint` tells it where the events
are on the page; `checked` (optional, YYYY-MM-DD) says a human verified the coordinates, so
`scripts/check_venues.py` reports the venue as VERIFIED instead of asking OpenStreetMap (`--recheck` asks anyway).

`data/artists.json`: `{ "artists": { "Dub Inc": { "genres": ["reggae", "dub"], "source": "https://fr.wikipedia.org/wiki/Dub_Inc",
"checked": "2026-10-13", "festivals": ["Summerjam 2026"], "tour_checked": "2026-10-13" } } }` – `source`
may be `manual` for hand corrections, which the scraper then never changes.

`data/runs.json`: one entry per scraper run (counts, failed sources, dropped candidates with reasons). Shown
in the Mischpult (tabs Läufe and Aussortiert).

Check everything: `make validate` (strict: `make validate-strict`). Format: `make fmt-data`.

## Development

```sh
make              # help: all targets
make dev          # Vite dev server with hot reload on http://127.0.0.1:5173 (data/ served from the repo)
make build        # npm ci + vite build → dist/ (data/ copied, sw.js + manifest by vite-plugin-pwa)
make serve        # the production build on http://127.0.0.1:4173 (vite preview)
make check        # lint + validate + test + build + first-paint budget + smoke – must be green before every commit
make deploy       # check, commit, push → GitHub Pages deploys
make icons        # re-render PWA icons from public/img/logo/jahgenda.svg
make status       # last deploys and the last scraper run
```

The page is Svelte 5 (runes) + Vite 6: the source lives in `src/`, static files in `public/`, the build in
`dist/` (gitignored). Dependencies are pinned in `package.json` (`npm ci`); beyond Node 22+ you need Python 3
(scripts, tests, validator) and the GitHub CLI for `make status`. `data/` stays at the repo root as the
scraper's contract – the build copies it into `dist/data`, the dev server serves it from the repo.

### First paint

A first visit, often from a WhatsApp or Instagram link on a slow phone line, used to see a dark screen until the
bundle was in (about 3 s on Slow 3G, #99). Now `index.html` carries a **boot shell** (`#boot`): the header, the
filter line's room and the loading skeleton, in the same markup and classes as `Header.svelte`,
`FilterBar.svelte` and `Status.svelte`. The build puts the page's stylesheet and `store.js` inline
(`vite.config.js`, jahgenda-boot), so nothing holds that paint back: the header is on screen as soon as
`index.html` is in (about 0.9 s on Slow 3G). A small inline script gives the shell the language, the slogan
(Header.svelte takes the same pick from `window.jahBoot`) and the pills the app will show, and starts the
requests for `data/shows.json` and `data/genres.json` (`src/lib/load.js` hands those responses to the app's
first load); `src/main.js` removes the shell in the task that mounts the app, and nothing moves.

Changing the header, the filter line or the skeleton: change `#boot` in `index.html` the same way.
`e2e/tests/boot.spec.js` compares the two first frames in every project and language and measures the paint
on Slow 3G (≤ 1.5 s, Chromium); `tests/boot.test.mjs` keeps the shell's words equal to `src/i18n`;
`make first-paint` (part of `make check`) fails when something render-blocking comes back or the page grows
past 24 KB gzipped.

### End-to-end tests

`e2e/` is a small [Playwright](https://playwright.dev) project that drives the real page in a browser. Every
spec runs on five projects: desktop Chrome (1280×800), an iPhone 13 emulated in Chromium, «Android 360»
(Chromium 360×780, touch), «iPhone WebKit» (the iPhone 13 in WebKit) and «iPhone SE WebKit» (375×667 in
WebKit at 200 % text – the A18 release setup, the `textScale` option of `e2e/tests/helpers.js`). Where an
engine lacks what a check needs (CDP in WebKit, a download event for a calendar file, routing past the
service worker) the test says so and runs where it can. One spec per area – list, the filter line
and its Wann / Wo / Was sheets (`filters.spec.js`), the defaults and the remembered Wo and Was
(`filter-memory.spec.js`), the three views (the map really loads Leaflet), the privacy page and the hosts a
list visitor contacts (`privacy.spec.js`), the rows and the show
sheet (`rows.spec.js`, `sheet.spec.js`), the logo that moves over into the filter line (`bar-logo.spec.js`:
hidden at the top, at the line's right end once the header is gone, never over a chip or moving one at
320–1280 px in DE / FR / EN, gone while searching and on Karte, «nach oben» and the focus, the installed app's
status bar), Mein Plan (`plan.spec.js`), «In meinen Kalender» opening
`ics/<id>.ics` on an iPhone (`ics.spec.js`; the blob offline and on a Mac, Google Calendar elsewhere, the way
back when the file is gone or the network drops), the installed app (`standalone.spec.js`: safe-area insets
of 47/34 px over CDP, the tab bar and every sheet above the home indicator, no «App» pill, nothing past the
right edge), the install sheet per platform (`install.spec.js`), new versions applying by themselves and
«Neu laden» (`pwa.spec.js`), Back after a sheet led to another tab (`history.spec.js`), sold-out shows
(`soldout.spec.js`), the loading, error and empty states (`states.spec.js`), the feed links
(`subscribe.spec.js`), old list links going silent, the phone layout of the rows and cards (`phone.spec.js`),
a spy that the page never touches `navigator.geolocation` (`no-geo.spec.js`), every page loading without
console errors, the boot shell (`boot.spec.js`: the hand-over moves nothing, the header within 1.5 s
on Slow 3G), and the
Mischpult (`pages.spec.js`: tabs by hash and keyboard, the watchdog colours, deduped «Aussortiert» and the
«Gehört rein» link, the log/review redirects, hidden from the public page; `a11y-mischpult.spec.js`: axe on
each of its tabs). The interaction tests run against a fixture served in place of `data/shows.json`, so they
do not depend on what the scraper found; the load and console checks use the real data. The fixture's dates
are relative to a fixed «today» (2026-10-14, `e2e/tests/helpers.js`) and the page's clock is set to that day
(Playwright `page.clock`), so the calendar, the weekend and the month boundaries look the same on every day
of the year – with the real date, six calendar tests failed in the last days of each month and the axe check
on every Friday to Sunday. `E2E_TODAY=YYYY-MM-DD` runs the suite on another day; it passes on any (checked:
every day of a week, month ends, the 1st, 31 Dec, February 2027 and both clock changes), so a test that holds
on some days only shows up there instead of in a random CI run.

```sh
make e2e                                   # build, npm ci, download Chromium + WebKit, run the suite (vite preview of dist/ on :4173)
E2E_TODAY=2026-12-31 make e2e              # the same on another «today» (E2E_PORT=4174 when :4173 is taken)
cd e2e && npx playwright test --project="iPhone 13" tests/phone.spec.js   # one project / one file
cd e2e && npx playwright test --ui          # Playwright's UI mode
cd e2e && node adhoc.js https://jahgenda.ch/ shot.png   # ad-hoc script against any URL
```

`make e2e` is not part of `make check` (browser download, network for Leaflet and tiles); CI runs it as
its own job in `validate.yml` and uploads the report and traces when it fails. The fixed «today» is a plain
Wednesday mid-month, so that job also runs the date-sensitive specs (a11y, views, filters, rows, festival) on two
fixed edge days: Sat 2026-10-31 (a month's last day; today among the next month's leading days of the grid)
and Sun 2026-11-29 (one day left; a fixture show in a next-month cell). Both put the weekend on today's row,
where the red-on-red HEUTE pill once failed axe.

After every deploy, `pages.yml` runs a smoke against the live site (`e2e/live/`, `make smoke-live`, outside
`make e2e`): https://jahgenda.ch is a secure context, the service worker registers, and after a visit the
list still loads offline. `LIVE_URL=… make smoke-live` points it elsewhere.

### Changing the logo

Logo #10 (Swiss cross on red/gold/green stripes) is active: `public/img/logo/jahgenda.svg` is referenced in
the header (`src/components/Header.svelte`, and its copy in the boot shell of `index.html`) and the Mischpult,
as favicon, in the filter line once the header is gone (`FilterBar.svelte`) and in the manifest
(`vite.config.js`) / the PWA icons (`make icons` re-renders those). All ten variants live in
`public/img/logo/NN-name.svg` (icon) and `NN-name-wordmark.svg` (icon + wordmark); the picker page is
`design/logos.html` (https://jahgenda.ch/design/logos.html). To switch: copy the chosen
icon over `public/img/logo/jahgenda.svg`, run `make icons`, commit.

### Languages

The agenda speaks German, French and English (story #48); the owners' console (`mischpult.html`; `log.html` and
`review.html` only redirect there) and the stickers stay German.

- **Which language:** `?lang=fr|en|de` (the hreflang alternates in `index.html`) → the visitor's choice in
  the DE · FR · EN switch (Info sheet, saved in jahStore under `lang`) → on the first visit the first of the
  browser's languages (`navigator.languages`, in its order) that is `de*`, `fr*` or `en*` – «it-CH, en-GB» gets
  English → German. The URL hash (filters, show links) never
  carries the language, so every link works in every language.
- **Where the words are:** `src/i18n/de.js` is the source (Swiss spelling, «Show»), `fr.js` and `en.js`
  translate it key by key; a key missing there falls back to German. Components call `t("key", params)`
  from `src/i18n/i18n.svelte.js`, plain modules (`src/lib`, stores) the same `t` from `src/i18n/core.js`.
  Dates go through the formatters in `src/lib/dates.js` (Intl, de-CH / fr-CH / en-GB).
- **Edit a string:** change the value in all three tables. Placeholders are `{name}`; a plural is
  `{ one: "{n} Show", other: "{n} Shows" }` (picked by `params.n`); grammar that a template cannot carry
  (French prepositions: «au Tessin», «à Genève») is a function `(params) => string`.
- **Add a string:** add the key to `de.js`, `fr.js` and `en.js`, then use `t("area.name")` in the
  component (literal key, so the e2e scan in `e2e/tests/i18n.spec.js` knows it). Canton names are
  `region.<code>` in fr / en (German: `src/lib/regions.js`).
- **Taglines:** `data/slogans.json` has `slogans` (German, also the stickers) and `fr` / `en`; the same
  lists sit inline in `index.html` (`#slogans`, `#slogans-fr`, `#slogans-en`) – `tests/test_contract.py`
  keeps them equal, the validator checks all three.
- **Head and app:** `<html lang>`, description, og/canonical follow the language at runtime; the build
  writes `manifest.webmanifest` (German) plus `manifest.fr.webmanifest` / `manifest.en.webmanifest`
  (`vite.config.js`, name and description from the tables).

### Contributing (for Seraina and everyone else)

You can shape the agenda without touching code – four text files:

1. `scraper/criteria.md` – what counts as reggae, which places abroad count.
2. `scraper/bands.md` – move a band to _Included_ or _Excluded_; review the _Suggestions_ the harvester adds.
3. `data/venues.json` – add a venue (name, city, canton, coordinates, programme URL).
4. `data/genres.json` – allowed genre slugs, labels, style families and filter order (and `data/types.json`,
   the event types).

Edit on GitHub, commit to `main`, done. The next scraper run picks it up; the validator stops anything
that would break the page.

## Install on iPhone

Most visitors are on a phone, and the app is meant to live on the home screen (story S1, #86). An iPhone can
only install from **Safari**, through its Share menu («Zum Home-Bildschirm»): iOS has no install prompt a page
could trigger, so the page shows the steps instead (`src/components/pwa/InstallSheet.svelte`, the platform
rules in `src/lib/install.js`, the timing in `src/stores/install.svelte.js`).

- **When it comes on its own:** on a phone or tablet in the browser, from the first visit, at the first
  «＋ In meinen Plan» or when the first show sheet closes – never over another sheet, never within 8 s of
  landing on a show link, at most once per visit, and never in the installed app. «Später» or ✕ shows the toast
  «Jederzeit wieder: oben auf «App» tippen.», and the sheet comes on its own once more at most, on a visit at
  least 3 days later; «Verstanden» or an install ends it. The **«App»** pill in the header opens it any time
  (on a desktop it is the only way, and only where the browser offers an install). jahStore `install` keeps
  `{ auto, last, done }`.
- **The steps in Safari on iOS 26:** ① «Tippe unten rechts auf •••, dann auf Teilen» – with the rescue line
  «Kein ••• unten rechts? Öffne jahgenda.ch zuerst in Safari.» for the Safari view inside WhatsApp or Mail –,
  ② «Wähle «Zum Home-Bildschirm»» (maybe a little further down), ③ «Als Web-App öffnen» left on, then
  «Hinzufügen» top right. Every icon in the steps is drawn in place and has a spoken name.
- **The iOS-version caveat:** the ••• step is iOS 26 only – iOS 26 moved Share behind ••• and added «Als
  Web-App öffnen». On iOS 18 and older the sheet says «Tippe unten auf Teilen» and «Hinzufügen»; on an iPad
  Share is top right. The version comes from Safari's `Version/NN` in the user agent, because iOS 26 freezes
  the «OS 18_6» part (`iosVersion`, `ios26` in `src/lib/install.js`). When Apple moves the buttons again,
  those two and the `install.step*` strings in `src/i18n/*.js` are what to change – and a real iPhone is the
  only test: Playwright cannot open Safari's Share menu (Seraina's checks, #93 and #95).
- **Other browsers:** Chrome, Edge or Firefox on an iPhone get the address-bar steps with «Am zuverlässigsten
  geht es in Safari.»; an in-app browser (Instagram, Facebook, TikTok …) gets «Hier drin geht das nicht» with
  the way out to Safari or Chrome and «Link kopieren»; Android and desktop browsers that offer an install get
  [Installieren], Android without it the menu path.
- **A plan made in Safari stays in Safari:** the installed app has its own storage, so the sheet's tip says to
  install first and plan then, and Mein Plan says where it lives («nur in diesem Browser» / «nur in dieser
  App»). The same holds for the old address (see «Domain» above).

## Mein Plan (personal list)

«Mein Plan» (story S8, #88) replaced the star with Interessiert / Ich gehe and the Meine Shows list mode. In a
show sheet, **«＋ In meinen Plan»** plans the show and **«✓ In deinem Plan»** takes it out again; in the
list a planned show has a full-height gold edge and a ✓. The **Mein Plan** tab lists the upcoming planned
shows in date order as cards – the countdown («In 5 Tagen · Sa 5. Dez. · 22:30»; Heute, Morgen, Läuft), the
title (a tap opens the same show sheet), venue and town, [Tickets ↗ | Infos ↗] [In meinen Kalender] and
«Entfernen» with an 8 s undo toast; the tab badge counts exactly those cards. The heading says where the plan
lives: «2 Shows · nur in diesem Browser», or «… nur in dieser App» in the installed app. A plan made while the
plan was empty shows the toast «In deinem Plan ✓ – unten unter «Mein Plan»» (once per visit), unless the
install sheet comes instead.

The plan lives only on the device: jahStore `marks` (`localStorage` key `jahgenda.marks`; any value counts as
planned, so the old stars still count) plus `marks.missing` (since when a planned id is gone from the data). After
every good load – online, real data, at least one show – a past show leaves the plan 30 days after its day and a
missing one 30 days after it went missing; an offline, failed or mock load never prunes (`src/lib/plan.js`).
No account, no server, nothing is transmitted; without `localStorage` the plan lasts for the page view.

The tab's section is `.plan-tab`, never `.plan`: the show sheet's plan button is `.show-btn.plan`, and a
`.plan` section rule once gave that button the section's padding, so «＋ In meinen Plan» sat 4 px above «In
meinen Kalender» (#125; `sheet.spec.js` checks that both labels sit on the same line, on every project).

Lists are not shared (owner decision 2026-11-30: no logins, so a shared list made no sense): no list link,
no WhatsApp button, no list export; the one «Teilen» is in the show sheet and passes on that one show. Old list
links (`#m=…`, `#mine=…`) still open the page – the part is stripped from the address bar on load and when one
arrives on the open page, with no list and no note (`#m=…&view=map` opens the map). `tests/share.test.mjs`
fails when `navigator.share` shows up outside its allowed places or a `wa.me` link anywhere in `src/`.

## Privacy (Datenschutz)

`datenschutz.html` (owner, 2026-12-01: «mach noch eine datenschutzerklärung rein. wir verwenden absolut keine
daten von dir»; no Impressum – not required for a non-commercial Swiss hobby site) is the privacy policy for the
Swiss revDSG (duty to inform, Art. 19), plain and short: who is responsible (the two owners, named once in
`src/privacy/texts.js`; contact info@jahgenda.ch, no street address), what stays on the device (the jahStore keys,
the offline cache), GitHub Pages as the host, the map's two hosts, the services a tap leads to, the mail
forwarding, the rights. German shows by default, `#fr` / `#en` the other two – a CSS `:target` switch, so the
page is plain HTML without a script, readable offline (precached) and without JS; the Info sheet and the list end
link the one of the page's language. Every sentence was checked against the code; the text must change with it:

- **No other host before the map opens.** A list visitor contacts jahgenda.ch only – no preconnect in
  `index.html` (until 2026-12-01 there were two, to unpkg.com and tile.openstreetmap.org, and Chrome opened both
  connections on every load); Leaflet and the tiles come only when the Karte opens. `e2e/tests/privacy.spec.js`
  records every request host of the list, a show sheet, the Info sheet, Kalender and Mein Plan.
- **Drift guards:** `tests/privacy.test.mjs` fails when the map's hosts or a jahStore key are not named in all
  three languages, or the names show up anywhere else in the source; `tests/test_contract.py` (class `Privacy`)
  keeps the page an entry, precached, linked and script-free.

## Roadmap

See the [project board](https://github.com/users/markusbaumg/projects/2) and the
[issues](https://github.com/markusbaumg/jahgenda/issues). The redesign of 2026-11-30 is one card per story:
S1–S6 are the PRs #86, #83, #82, #79, #81, #80, S7–S11 the issues #87–#91 (released together in #124), S13
is #96; S12 (a weekly quality issue) was dropped. What the redesign took out – and must not come back by
accident – is listed in CLAUDE.md «Redesign decisions (owners, 2026-11-30)».
