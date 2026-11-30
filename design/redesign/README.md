# Redesign mocks (A17, #92)

Pictures of the redesign **target**, rendered on Mon 30.11.2026 from the final redesign plan (§0 owner decisions,
§3, §5 incl. the type rules §5.2 and the word list §5.7) and the live `data/shows.json` of that day (88 upcoming
shows, «Aktualisiert heute um 16:11»). They are a static mock (`kit/mock.html`), not the app: they show where wave 2
is heading and gate nothing. Where a mock and the plan disagree, the plan wins; where the app ships something
better, the app wins.

Names: `p390-*` iPhone 390 × 844 · `p360-*` Android 360 × 780 · `en390-*` English, iPhone 390 · `d1280-*` desktop
1280 × 800. All at 2× pixel density. «Today» in the mock is Mon 30 Nov 2026, so «Dieses Wochenende» is Fr 4.–So 6.
Dez. Mein Plan holds «15 Years Dubtopia» (Sa 5. Dez.) and «Ska 2: Goulamas'K …» (Fr 29. Jan.).

## What #92 asked for, and where to see it

| #92 item                                                                  | Images                                                                     |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 4 tabs, «App» and «ⓘ Info» in the header, tagline with tricolour dots     | `p390-list`, `p360-list`, `en390-list`, `d1280-list` (desktop: «App» only after the install offer, §3.2) |
| Wann per the plan: «Nächste 30 Tage · bis …», no «Morgen»                 | `p390-wann`, `en390-wann`                                                  |
| Wo with the town line under each region                                   | `p390-wo`, `en390-wo`                                                      |
| Show sheet with the «Teilen» row and a footnote without «Preis»           | `p390-detail`, `p360-detail-noticket`, `en390-detail-planned`, `d1280-detail-party` |
| Mein Plan: no «Alle in den Kalender», «Entfernen», badge = number of cards | `p390-plan`, `p360-plan`, `en390-plan`, `d1280-plan` (badge 2, 2 cards)   |
| K.O.S as PARTY, Grabenhalle at 20:30                                      | `p390-scrolled`, `d1280-detail-party` · `p390-list`, `p390-detail`         |
| One stale-data state                                                      | `p390-stale`                                                               |
| One EN set                                                                | `en390-*` (8 images)                                                       |
| Install sheet: iOS 26 ••• wording, rescue line under step ①               | `p390-install`, `en390-install`                                            |
| Install sheet: the in-app variant                                         | `p390-inapp` (iPhone), `p360-inapp-android`; Android prompt `p360-android` |
| The «Später» toast                                                        | `p390-toast`, `en390-toast`                                                |
| Counts from today's live shows                                            | all (88 shows: Konzert 62 · Soundsystem & DJ 14 · Party 8 · Festival 4)    |

## Index (one line per image)

- `p390-list.png` – Liste, top: header with App and ⓘ Info, tagline, slogan, filter line, Dezember, first days incl. «Dieses Wochenende» and Grabenhalle 20:30.
- `p390-scrolled.png` – Liste scrolled to Sa 5. Dez.: filter line and day strip stuck under the status bar; K.O.S Crew Dancehall Mood tagged PARTY.
- `p390-end.png` – Liste end: the last festivals of 2027, «Das sind alle 88 Shows.», «Über Jahgenda · Kontakt ›», update stamp.
- `p390-stale.png` – Stale data: «Zuletzt aktualisiert am 26. Nov. – manches ist vielleicht nicht mehr aktuell» above the list.
- `p390-filtered.png` – Wann = Wochenende and Wo = Bern & Solothurn set: chips filled, Suche shrinks to its icon, result line «3 Shows · Fr 4.–So 6. Dez. · Bern & Solothurn · Zurücksetzen»; the planned show carries ✓ and a gold edge.
- `p390-wann.png` – Wann sheet: Alle · Heute 0 · Dieses Wochenende 11 · Nächste 30 Tage (bis Di 29. Dez.) 32, month chips and «Bestimmter Tag? Im Kalender wählen».
- `p390-wo.png` – Wo sheet: «Ganze Schweiz» 88 and the seven regions with counts and a town line each.
- `p390-was.png` – Was sheet: Art (Konzert 62, Soundsystem & DJ 14, Party 8, Festival 4) and Stil (Reggae 76, Dub 26, Ska 32).
- `p390-detail.png` – Show sheet, Elijah Salomon at Grabenhalle 20:30: Tickets ↗, ＋ In meinen Plan, In meinen Kalender, Teilen, Auf der Karte zeigen, footnote «Von KI gesammelt – bitte beim Veranstalter prüfen.» (no Preis).
- `p390-plan.png` – Mein Plan with 2 cards (countdown line, Tickets, In meinen Kalender, Entfernen), badge 2, Safari note.
- `p390-planempty.png` – Mein Plan empty in the installed app: no App pill, no badge, «Was du im Browser geplant hast, bleibt im Browser.»
- `p390-cal.png` – Kalender as a date picker: filter line without Wann, month grid with show dots, Sa 12. Dez. picked, its 6 shows below, «✕ Ganzer Monat».
- `p390-map.jpg` – Karte without header, framed on the Swiss venues, clustered pins (JPEG: OSM tiles do not shrink as PNG).
- `p390-info.png` – Info sheet, top: the «Jahgenda als App» card, then «Über Jahgenda» (shipped about text and photo).
- `p390-info-end.png` – Info sheet scrolled to the end: Kalender abonnieren, «Show fehlt oder falsch?» info@jahgenda.ch, Sprache DE/FR/EN, update stamp.
- `p390-install.png` – Install sheet in Safari on iOS 26: step ① «Tippe unten rechts auf •••, dann auf Teilen» with the rescue line under it, steps ② ③, tip, Später / Verstanden; the ••• in the Safari bar ringed.
- `p390-toast.png` – After «Später»: the toast «Jederzeit wieder: oben auf «App» tippen.» (no «Info → App installieren»).
- `p390-inapp.png` – Install sheet in an iPhone in-app browser: «Hier drin geht das nicht. Tippe auf ••• und dann «In Safari öffnen».», Link kopieren; the in-app ••• ringed.
- `p360-list.png` – Liste on a 360 px Android phone.
- `p360-filtered3.png` – Liste at 360 px with all three filters set (Wann, Wo, Was) and the result line.
- `p360-was.png` – Was sheet at 360 px.
- `p360-detail-noticket.png` – Show sheet without a ticket link: the primary button is «Infos ↗», and the organiser row is left out when it would repeat it.
- `p360-plan.png` – Mein Plan at 360 px.
- `p360-android.png` – Install sheet on Android Chrome: «Jahgenda als App – eigenes Icon, geht auch offline.», Später / Installieren.
- `p360-inapp-android.png` – Install sheet in an Android in-app browser: «Tippe auf ⋮ und dann «In Chrome öffnen».», Link kopieren.
- `en390-list.png` – English list: tagline «… SWITZERLAND», «Jah knows where it's at.», tabs List · Map · Calendar · My plan.
- `en390-wann.png` – English When sheet (Next 30 days, until …; «A specific day? Pick it in the calendar»).
- `en390-wo.png` – English Where sheet with town lines.
- `en390-detail-planned.png` – English show sheet of a planned show («✓ In your plan», Share row).
- `en390-plan.png` – English My plan with 2 cards and Remove.
- `en390-info.png` – English Info sheet.
- `en390-install.png` – English install sheet, iOS 26 ••• wording and rescue line.
- `en390-toast.png` – English «Later» toast.
- `d1280-list.png` – Desktop Liste: top stripe, header with ⓘ Info only (plan §3.2: on desktop the «App» pill appears only once the browser has offered install), filter line, list in the reading column.
- `d1280-detail-party.png` – Desktop show sheet as a centred dialog: K.O.S Crew Dancehall Mood, PARTY.
- `d1280-cal.png` – Desktop Kalender.
- `d1280-plan.png` – Desktop Mein Plan.

## Choices the mock makes beyond the plan (owner calls taken by default)

- **Suche shrinks to its icon** while any filter is set, and the Wann chip never shrinks, so the set filters stay readable on a phone.
- **Mulhouse, Saint-Louis and Weil am Rhein count as Basel & Aargau** (with Lörrach and Freiburg i. Br.). The plan's fallback for France (→ Romandie) would put Mulhouse (Clinton Fearon, 22 May) in Romandie.
- **Town line rule:** up to 3 Swiss towns with the most shows in the region, plus the busiest town abroad if there is one.
- **Lockup at 360 px** shrinks by about 4 % so «App» and «ⓘ Info» fit beside it.
- **PARTY tag** is outlined in the text colour; Soundsystem stays gold-outlined, Festival gold-filled, Konzert has no tag.
- **EN words the §5.7 list does not have:** «A specific day? Pick it in the calendar», «Type» / «Style», «Line-up to follow», «Info ↗».
- **Safari and in-app bars** are drawn only for orientation, with the ••• to tap ringed in gold; they are not part of the app.

## Findings for the builders (wave 2)

- Long chip values ellipsize: «Bern & …» already at 390 px with two filters (`p390-filtered`), and «Ber…», «S…» at 360 px with all three (`p360-filtered3`). Worth a shorter chip label per region and type (e.g. «Bern», «Sound») or letting the filter line scroll.
- The map frames well at zoom 7 with whole-zoom snapping; the app uses `zoomSnap: .5` (zoom 6.5), which showed tile seams in headless renders.
- Like the live app, the mock still leads a sold-out show with a green «Tickets ↗» and puts «Line-up folgt» under every multi-day festival; both are open for the show sheet and the list.
- «STIMMEN Festival» (Jan Delay, a single concert) is typed Festival by the §5.2 title rule.

## Re-render

```sh
(cd e2e && npm ci)                                   # Playwright
node design/redesign/kit/shoot.cjs /tmp/jah-raw      # 37 raw PNGs, fails on page errors or sideways scroll
python3 design/redesign/kit/optimise.py /tmp/jah-raw design/redesign   # 256-colour PNGs, JPEG q80 above 250 KB
```

`ONLY=install` renders a subset. The mock needs the network (Leaflet and OSM tiles from unpkg / openstreetmap.org).
Its «today» is fixed in `kit/mock.html` (`TODAY`); move it together with the data when re-rendering on another day.
