# Jahgenda – project rules for Claude

Jahgenda is a static agenda of reggae, dub and ska shows in Switzerland (GitHub Pages). The data is not
written by code but by Claude Code skills that run as routines. Read `README.md` first – it explains the
layout. The site UI is German; code, docs and config are English.

## Who owns what

- **Humans own:** `scraper/criteria.md`, `scraper/bands.md` (except the _Suggestions_ section),
  `scraper/sources.json`, `index.html`, `src/` (the page: components, stores, styles, `src/sw.js`), `public/`,
  `vite.config.js`, `package.json`, `README.md`, `CLAUDE.md`.
  Skills never change these files – with one exception: skills may append lines under _Suggestions_ in
  `bands.md`.
- **Skills own:** `data/shows.json`, `data/artists.json`, `data/runs.json`, `data/status.json` (heartbeat),
  `data/venues.web.json` (derived from `venues.json` by `scripts/format_data.py`; a skill that adds a venue commits it too). Humans may correct them;
  skills respect hand corrections (`"source": "manual"` in artists.json).
- **Humans also own:** `data/genres.json` (allowed genre slugs, labels, style family, filter order — single source
  of truth for validator, scraper and page), `data/types.json` (the event types of the optional show field `type`,
  same shape) and `public/store.js` (every client-side persistence goes through `window.jahStore`;
  never call localStorage directly, so the backend can be swapped later).
- **Shared:** `data/venues.json` – humans maintain venues (coordinates, programme URL, `scrape` flag),
  skills add new venues they encounter but do not change existing ones.

## Iron rules for skills

1. **Never invent.** Every show needs a `source_url` – the page where it was found – and a venue in
   `data/venues.json`.
2. **`scraper/bands.md` beats `scraper/criteria.md` beats own judgement.**
3. **Before every commit:** `python3 scripts/format_data.py && python3 scripts/validate_shows.py` must
   pass. Otherwise commit nothing.
4. **Every run leaves a trace:** an entry in `data/runs.json` (what was found, what was dropped and why,
   which sources could not be loaded) and the heartbeat `data/status.json`. Commit even when nothing
   changed; on failure commit `status.json` with `"ok": false`. This is what the Mischpult and the watchdog show.
5. **Commit only `data/*` and `scraper/bands.md` (Suggestions).** Everything else is off limits.
6. **When in doubt, leave it out.** One show too few beats one invented or wrong show.
7. **Do not work around bot protection.** A blocked source is skipped and logged.

## Commands

```sh
make              # help: all targets
make check        # lint + validate + test – must be green before every commit
make dev          # dev server with hot reload (http://127.0.0.1:5173)
make serve        # build and view the production build locally (http://127.0.0.1:4173)
make scrape       # run the scraper now (Claude Code, subscription)
make e2e          # Playwright end-to-end tests (e2e/, desktop + iPhone) – own CI job, not part of check
```

Skills: `/scrape-shows` (update shows), `/harvest-bands` (suggest bands from festival line-ups).
Tests: `make test` (`python3 -m unittest discover -s tests`). Every commit on `main` must pass `make check`.
Before pushing a change to `index.html`, `src/` or `public/`, also run `make e2e` (Playwright, every spec on five
projects: some 1100 tests, many minutes locally, about 45 min in CI) — CI runs it
on Linux, whose wider fonts have caught overflow that a Mac run missed (2026-10-13: a `white-space: nowrap`
headline at 200 % text size). The e2e fixture and the page's clock sit on a fixed «today» (2026-10-14,
`e2e/tests/helpers.js`), so the suite gives the same result on every day; CI also runs the date-sensitive specs
on Sat 2026-10-31 and Sun 2026-11-29 (`validate.yml`). A test that touches dates must also pass with
`E2E_TODAY=YYYY-MM-DD make e2e` on a month's last day, the 1st, a Friday to Sunday and 31 Dec.

## Setup and decisions (so nothing gets lost)

- **Owners:** Kusi (markus.baumgartner@gmail.com / markus.baumgartner@amaise.com for the cloud routines, GitHub `markusbaumg`) and Seraina. Site UI German, everything
  else English. Kusi is called "Kusi" on the site, never "Markus".
- **Repo / live / board:** github.com/markusbaumg/jahgenda · https://jahgenda.ch/ (custom domain since 2026-11-30,
  Hostpoint DNS → GitHub Pages, set in the repo's Pages settings, no `CNAME` file; the old
  markusbaumg.github.io/jahgenda/ redirects; README «Domain») ·
  project board https://github.com/users/markusbaumg/projects/2 (public; columns Backlog / Let's Build /
  In progress / In review / Done; every story has an area prefix `scraper:` `data:` `ui:` `ops:` `docs:`
  and matching labels; keep it in sync with real work; the redesign is one card per story: S1–S6 the PRs #86,
  #83, #82, #79, #81, #80, S7–S11 the issues #87–#91, S13 #96, S12 dropped; closed cards of removed features
  are listed in the «Reversed» block below; some carry a one-line comment saying so).
- **Routines (Claude Code cloud scheduled tasks, on Kusi's personal account again since 2026-11-30; full spec and
  how to move them to another account: `scraper/routines.md`):** "Jahgenda –
  Shows (täglich)" `trig_01A32b5MMKD4WP9LRWVahoJF`, cron `7 5 * * *` UTC (06:07 Zurich in winter), model
  claude-opus-5-5, prompt runs `/scrape-shows` with `JAHGENDA_RUNNER=cloud`, pushes straight to `main` and ends with
  a push notification; "Jahgenda – Bands (monatlich)" `trig_01BWY98Bad6grJQcM9K3cMCm`, cron `0 6 1 * *`.
  Environment "Default" `env_01DjniiwyKBnsHAzi1ECBn9P`, which must have **Network access = Full**. No connectors
  (cleared on purpose: the runs read untrusted web pages). The amaise-account routines (`trig_01T3UeEu…`,
  `trig_016XrT…`, env "kusi") stopped after the run of 2026-11-26 (#72); they are not visible from the personal
  account — pause or delete them there so they never double-run. The routines stay on the personal account (owner
  decision 2026-12-02, #103; no move to amaise). Fallback: `make cron-install` (launchd 08:40 on the
  Mac, `scripts/scrape_if_stale.sh` scrapes only when no scrape-shows run landed in the last 12 h).
- **Monitoring:** `.github/workflows/watchdog.yml` + `scripts/check_freshness.py` (daily 08:17, 14:17 and 20:17 Zurich; max age 30 h since #58 — GitHub dropped both cron fires on 2026-10-13; when no run shows up,
  `gh workflow run watchdog.yml` fires it by hand, `make watchdog` runs the check locally): stale
  > 30 h or `status.json` ok:false → issue labelled `scraper-failed`, the one alert: it @-mentions the owner when
  > it opens, later checks only edit its text (no comments, no new mention), healing posts one comment and closes
  > it; the run stays green while the issue is in sync and fails only when the watchdog cannot reach or update
  > GitHub (since 2026-11-30, «quiet CI»). Skills write `data/status.json` every run and commit even without changes.
- **Data rules:** genres only from `data/genres.json` (its order = filter order); Seraina's core list is
  reggae, ska, rocksteady, ska-punk, dub, plus dancehall (in the Reggae family, below). Nearby places abroad
  (criteria.md → Nearby) use country codes D/F/I/A/FL as `canton`. Every show needs `source_url` and a venue in
  `data/venues.json`. Optional `tickets` link. Optional `sold_out: true` (#98, owner call 2026-11-30): set only
  when the ticket or event page says sold out, dropped once it sells again, never `false`, never «ausverkauft»
  in the title; the row says it, the show sheet and the Mein-Plan card show a red «Ausverkauft» plate (the
  sheet has no green button), and the ticket shop stays reachable but is never green (a muted row in the
  sheet, a plain button on the Mein-Plan card). Festivals: spec in `design/festival-spec.md` (end_date + days).
  Optional `type` (story S5 of the redesign): one slug of `data/types.json` (concert, soundsystem, party, festival),
  set only when the event page says so and only on a show that has none (skills never change or remove an
  existing `type`, it may be a hand fix), never backfilled; a show with `end_date` can only be `festival`; without
  it the page derives the type from the title. Every genre except `festival` has a `family` in genres.json (a
  genre whose own family is itself: reggae, dub, ska — the Was filter's styles); dancehall is Reggae (owner
  decision 2026-11-30).
- **UI decisions (the app as it is since the redesign release, 2026-11-30/12-01):** a calm phone app first –
  most visitors use it installed on the home screen; the desktop shows the same app in a centred column. Dark
  warm theme, red #d8342f / gold #f2b632 / green #1e8f4e; logo #10 (Swiss cross on stripes,
  `public/img/logo/jahgenda.svg`, served as `img/logo/jahgenda.svg`); "Jahgenda" is always one word ("Jah"
  cream, "genda" gold); tricolor stripe top and bottom. Header: the lockup (logo links to «./»), the «App» pill,
  «ⓘ Info», the tagline «Reggae • • • Dub • • • Ska • • • Schweiz» (dots, no dash) and the rotating slogan. One
  sticky filter line «Suche · Wann · Wo · Was» (sheets, README «Filters»); the list as show cards under day
  headings (2026-12-01, below); the canton coat of arms is decoration, never a control; one tap on a show opens
  its sheet with every action (Tickets, «＋ In meinen Plan», «In meinen Kalender», «Infos beim Veranstalter»,
  one «Teilen», «Auf der Karte zeigen»); four tabs at the bottom Liste · Karte · Kalender · Mein Plan (the app
  opens on Liste; logo-striped map pins; Kalender is a date picker); «Mein Plan» on this device only; short
  per-show hashes in links; the install sheet with the exact steps + the «App» pill; the Info sheet (install
  card, «Über Jahgenda» with the photo in its red/gold/green ring, feeds, contact, DE · FR · EN, stamp); the
  list end (count, «Über Jahgenda · Kontakt ›», one plain stamp line); no link underlines; «Show» everywhere,
  counters too.
- **Redesign decisions (owners, 2026-11-30; plan «Jahgenda Pocket», stories S1–S13, S12 dropped):** Kusi: «the
  UX is broken … too many features» – simplify a lot, phone-first installed app, keep the look. His five
  answers: (1) Seraina checks install on a real iPhone; since 30.11 the check follows a release instead of
  gating it (#93, #95; her iOS version is still to ask) – Playwright cannot open Safari's Share menu; (2) the scraper fix (#72) before the
  release – done, daily cloud routine; (3) the tagline with the tricolour dots, no dash; logo, stripes and the
  rotating slogan stay; the tab is «Mein Plan» / «Mon programme» / «My plan»; (4) «Party» stays a type of its
  own next to «Soundsystem & DJ», dancehall is Reggae; (5) exactly one «Teilen» per show, in its sheet (the
  phone's share menu, else the link is copied) – nothing else shares. **Reversed – do not bring these back**
  (the earlier decision → what replaced it):
  - canton coat of arms click = filter, cantons multi-select, the canton panel (#39, #40) → decoration only;
    Wo is 7 regions (S9);
  - the Liste | Kalender | Karte switch, the remembered view (#7) → the tab bar, never remembered (S7);
  - the calendar month grid with show pills and genre colours + legend (#7, #54 point 2) → Kalender as a date
    picker with a gold dot per day (S10);
  - Meine Shows: the ★ (also «★ after Wann»), Interessiert / Ich gehe, the list mode and its .ics export, the
    `#m=` / `#mine=` share link and WhatsApp (#8, #25, #34, #54 point 7) → «Mein Plan» (S8); sharing cut (S3),
    old list links open the page and go silent;
  - «Link zu dieser Auswahl» (2026-10-13 review) → gone with sharing (S3); the filters still live in the hash;
  - the position on a tap / silent locate, «≈ 17 km», the SBB link, the nearest-show hint, «Nähe ◎» (#40, #41,
    #45, #54 point 8) → no position at all (S4; `tests/no-geo.test.mjs`, `e2e/tests/no-geo.spec.js`);
  - one nudge per visit, the subscribe sticker, the install sticker from the 2nd visit, «Nie mehr zeigen»
    (#54 point 4) → the install sheet is the one nudge left: first visit, at the first plan or when the first
    show sheet closes, «App» pill any time (S1); the feeds are plain links in Info (S7);
  - the footer language switch, the «Über uns» band, the bottom bar with result count + stamp, the Roadmap and
    GitHub links (#44, #48) → the Info sheet and the list end (S2, S7);
  - Wo / Wann as icons on phones (#54 point 5) → words in the filter line, which ellipsize (S9);
  - the 3-line row with inline actions, desktop actions on hover / focus, the «Mehr» sheet (#54 point 6,
    revamp S4) → one tap, one show sheet (S8);
  - zebra rows and the date column of the old list → day headings over show cards (S8, the look of 2026-12-01);
  - the «Gut zu wissen» box (#54 point 3) → the sheet's footnote «Von KI gesammelt – bitte beim Veranstalter
    prüfen.» and the About text;
  - the genre chip row, the Wann histogram and Von / Bis (#30, #38) → the Wann and Was sheets (S9), a festival
    is an Art type, not a chip; festival ghost rows in later months → the card in its start month (S8);
  - past shows on request → never shown (a running festival is not past);
  - the weekly quality-review issue (#35) → dropped (#75; S12 dropped); dead links: `scripts/check_links.py` by hand.
  Still in force from 2026-10-13: «Show» everywhere, the logo link to «./», no logo watermark in About, Back
  closes sheets, the filters in the hash, DE · FR · EN, the Mischpult, the Playwright suite in `e2e/` as its own
  CI job. #54 (closed) points here.
- **List look (owner, 2026-12-01, after the redesign release):** «the days need more space in the vertical
  direction», «It looks too packed in the vertical direction», «It's too flat somehow: the shows and the
  dividers.» → every show is a raised card on the 16 px column edge, 8 px apart, no divider lines; bold day
  headings (weekday muted, red Fr–So; small tricolour bar) with ~24 px of air between days; the month heading
  one step larger. Picked from three judged variants (show cards 15.5, one plate per day 15.5, date rail 12;
  README «The look of the list»). Keep the air: if the list ever feels too long, trim the gap between days
  (to ~20 px) before the 8 px card gap or the 12/13 px card padding.
- **Beta/design review (2026-10-13, #47/#52) and the owners' calls in #54:** what still holds is listed at the
  end of the redesign block above (the filters in the URL hash – today's format in README «Filters» –, Back
  closes sheets, «Show» everywhere, the logo link, no watermark in About, the Playwright suite in `e2e/` as its
  own CI job); everything else they decided was reversed on 2026-11-30.
- **Back after a sheet's tab link (2026-12-01, Kusi on his iPhone: «after Auf der Karte zeigen I cannot go back»):**
  a sheet that leads to another tab («Auf der Karte zeigen» → Karte, Wann «Bestimmter Tag?» → Kalender) is a step,
  not a tab switch: Back / the «‹ Zurück» pill on that tab brings that sheet back over the tab, row and calendar day it
  came from; the next Back closes it, the one after leaves. Tab-bar taps still never add a Back entry.
- **Filter defaults and memory (owner, 2026-12-01, dictated):** «For the filter, set the default filters to
  concert and festival. Additionally, remember the settings in the local storage from all the filters except for
  the keyword search and the variant. I don't know. Come up with an idea of what we could do or not.» Left out by
  default: «SoundSystem/Party». Built as: Art is a set (several types at once, «Alle» = every type); a first
  visit shows Konzert + Festival; **Wo and Was are remembered** (jahStore `filters`, `{ v: 1, wo, art, stil }`),
  written only when the visitor changes Wo or Was; «the variant» was read as **Wann** – Suche and Wann are
  never remembered, nor the tab (the app opens on Liste). A filter link shows the sender's view and never writes
  the memory; an address without a filter is the memory, else the defaults; «Zurücksetzen» = the defaults, the
  memory removed. The hash always names the Art (`art=concert,festival`, `art=all`); a link without `art=` is
  every type, as old links always meant. What the default hides is named (the Was control, the result line)
  and offered at the list end and in the empty state («25 weitere Shows: Soundsystem & DJ, Party · Zeigen»).
  Trade-off, accepted: soundsystem nights are core to the scene, and about a quarter of the upcoming shows
  (25 of 111 on 2026-12-01) are now one tap away – revisit if visitors miss them.
- **The logo moves over (owner, 2026-12-01, dictated):** «when scrolled down, show the jahgenda logo on the
  right, so it moves over» → once the header's lockup is off screen, the filter line shows Jahgenda at its
  right end, a button «Jahgenda – nach oben» (back to the top, the focus on the header's logo link). The
  chips come first: it only takes the room they leave (mark + JAHGENDA, else the mark, else nothing) and never
  moves one, so on most phones at 100 % text the default line is full and it does not show; not while
  searching, not on Karte (README «Filters», `FilterBar.svelte`).
- **Mischpult (owners' console, story #55):** `mischpult.html` is the second Vite entry (`src/mischpult/`) and the
  one tool for the owners: tabs Status (heartbeat + watchdog verdict), Läufe (the run log), Aussortiert (dropped
  candidates, deduped across runs, «Gehört rein»), Quellen & Venues, Prompt & Regeln, Genres — each by
  hash (`#status`, `#laeufe`, `#aussortiert`, `#quellen`, `#prompt`, `#genres`). `log.html` / `review.html` are
  only redirects to `#laeufe` / `#aussortiert`. Hidden: no links from the public pages, noindex, not in robots.txt
  (a Disallow line would advertise it), not in the service worker's precache. Never call it «admin» (scanners
  try that path first).
- **Datenschutz (owner, 2026-12-01, dictated: «mach noch eine datenschutzerklärung rein. wir verwenden absolut
  keine daten von dir. impressum brauche ich nicht, oder?»):** `datenschutz.html` (DE · FR · EN, README
  «Privacy»), no Impressum. The one exception to «Kusi, never Markus»: the policy names the two people
  responsible in full, as the owners wrote them – only in `src/privacy/texts.js` (`RESPONSIBLE`). A list visitor
  contacts no host but jahgenda.ch: no preconnect, font, script or image from another origin outside the Karte.
  A change that contacts another host, stores another key or links another service changes the policy in the
  same PR (`tests/privacy.test.mjs`, `e2e/tests/privacy.spec.js` guard the hosts and keys).
- **Design documents:** `design/logos.html` (picker), `design/festival-spec.md` (the data model holds; its
  rendering is superseded), `design/pwa-spec.md` (superseded in part: install, sharing, updates – notes at its
  top), `design/ui-revamp.md` (the look, the motion tokens and the contrast / size / focus / reduced-motion rules
  hold; its components and the gestures and a11y semantics of removed features are superseded – note at its top), `design/redesign/` (the redesign mocks, A17), `design/promo-plan.md` (domain
  jahgenda.ch, registered 2026-11-30; stickers; QR), `design/monitoring-plan.md`. Where a design document and
  README / this file disagree, README and this file win. Promo concept for Seraina as a Claude artifact:
  https://claude.ai/artifact/V4gf752tMY4EaeDRgaaoAD
- **History:** the «Soundsystem Swiss» revamp S1–S8 (#21–#28) and festival support (#6),
  2026-10-13, set the look (display-face lockup, tricolor month heads, day groups with HEUTE/MORGEN, motion
  tokens, reduced-motion/contrast rules); the page moved to **Svelte 5 + Vite** in #33 (approved 2026-10-13,
  still a static build on GitHub Pages; data contract, skills, validator, routines and watchdog unchanged); the
  redesign (wave 1 S1–S6 as PRs #86 #83 #82 #79 #81 #80, wave 2 S7–S11 as #124) replaced rows, filters, views
  and Meine Shows on 2026-11-30/12-01.
- **Source layout (story #33):** `index.html` at the root is the Vite entry; `src/` holds the page
  (`main.js`, `App.svelte`, `components/` with a stylesheet next to each part of the page, `stores/` – the
  reactive state that replaced the app.js IIFE –, `lib/` – the former lib.js split by topic, same exports,
  tested by `tests/*.test.mjs` –, `styles/` – tokens, base, links, motion and `index.css`, the one list of
  stylesheets in cascade order – and `sw.js`, the service-worker source for vite-plugin-pwa); `public/` holds
  what is copied unchanged (img/, fonts, robots.txt, `404.html`, the log/review redirects to the Mischpult and `store.js`);
  `data/` stays at the root as the scraper's contract (the build copies it into `dist/data`, the dev server
  serves it); `dist/` is the build (gitignored) that pages.yml uploads, with `dist/style.css` (the stylesheets
  concatenated) for design/logos.html (not precached). The vanilla root files (app.js, style.css, lib.js, callout.js, pwa.js,
  sw.js) are gone. Versions are pinned exactly in `package.json`. `make check` = lint + validate + test + build
  + first-paint + smoke.
- **First paint (#99, 2026-12-01):** measured on Slow 3G (400 kbit/s, 400 ms RTT, CPU 4×, empty cache, 390 px) the
  live page showed a dark screen until the bundle was in: header at 3.1 s, first row at 4.3 s. `index.html` now has a
  boot shell (`#boot`: header, the filter line's room, the skeleton – the app's own markup and classes, no ids,
  inert) and the build puts the stylesheet and `store.js` inline (vite.config.js jahgenda-boot), so the header
  paints when `index.html` is in (≈ 0.9 s); its inline script mirrors the app's language, slogan pick
  (`window.jahBoot`) and «App» pill, and starts the shows' request early (`src/lib/load.js` takes it). `src/main.js`
  removes the shell in the mounting task; the top stripe lives in `index.html`. A change to the header, the filter
  line or the skeleton needs the same change in `#boot` – `e2e/tests/boot.spec.js` (same boxes in every project,
  ≤ 1.5 s on Slow 3G), `tests/boot.test.mjs` (words) and `make first-paint` (nothing render-blocking, ≤ 24 KB gz)
  catch a miss. No bundle split (the header no longer waits for the bundle).
- **Languages (story #48):** the agenda is DE · FR · EN – German default, first visit follows the browser
  (fr*/en*), the switch in the Info sheet is remembered (jahStore `lang`), `?lang=` for hreflang; every visible string is
  `t()` from `src/i18n` (de.js is the source, «Show» wording; fr «concert», en «show»); the hash stays
  language-free; owner pages and stickers stay German (README «Languages»).
- **Working style:** big features are built by background workflows in isolated worktrees
  (`.claude/worktrees/…`, gitignored) with a reviewer, then merged by hand into `main`; merged branches are
  deleted by hand – GitHub's «Automatically delete head branches» (Settings → General) is the owner's toggle
  and off as of 2026-12-01; `make check` must be green before every push; GitHub Pages deploys every push to `main` once its CI job `ci` (make check) passed
  (pages.yml runs on `workflow_run` of CI; a red e2e job does not hold the deploy back). CI runs on pushes to
  `main` and on pull requests only, so a branch runs it once, through its PR (`gh workflow run validate.yml
  --ref <branch>` for a branch without one).
