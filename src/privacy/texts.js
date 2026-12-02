/* The privacy policy (Datenschutz, owner 2026-12-01: «mach noch eine datenschutzerklärung rein. wir verwenden
 * absolut keine daten von dir»), written for the Swiss revDSG / nDSG (the duty to inform, Art. 19): who is
 * responsible, what the page keeps, who else sees what and why, the rights. Plain and short, and true to
 * what the code does – every sentence was checked against src/ on 2026-12-01; when the page starts to
 * contact another host, store another key or link another service, this text changes with it
 * (tests/privacy.test.mjs and e2e/tests/privacy.spec.js hold the hosts and the keys to it).
 *
 * German is the source, French and English translate it block by block (the same sections, the same
 * blocks, the same links – tests/privacy.test.mjs). The build renders it into datenschutz.html
 * (src/privacy/render.js, vite.config.js): a string is a paragraph, an array a list. Inline:
 *   [label](https://…)  a link (https:, mailto: or a page of the site)
 *   {responsible}       the names below, joined in the language («… und …», «… et …», «… and …»)
 *   {mail}              the contact address as a mailto: link
 *   {date}              UPDATED in the language («1. Dezember 2026»)
 * Everything else is escaped. */

// The two people responsible, as the owners wrote them – the one place their names are in the source.
export const RESPONSIBLE = ["Markus Baumgartner", "Seraina Wieckert"];
// The one contact address of the site (ImprovMX forwards it, README «Domain»).
export const CONTACT = "info@jahgenda.ch";
// «Stand»: the day the text was last checked against the code.
export const UPDATED = "2026-12-01";

const GITHUB = "https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement";
const OSMF = "https://osmfoundation.org/wiki/Privacy_Policy";
const EDOEB = "https://www.edoeb.admin.ch/";

export default {
  de: {
    title: "Datenschutz",
    lead: "Kurz gesagt: Jahgenda sammelt keine Daten über dich. Keine Cookies, kein Tracking, keine Werbung, kein Konto, keine Formulare, kein Standort.",
    sections: [
      {
        h: "Wer verantwortlich ist",
        body: [
          "Jahgenda ist ein nicht-kommerzielles Freizeitprojekt aus der Schweiz. Verantwortlich im Sinne des Datenschutzgesetzes (DSG) sind {responsible}.",
          "Kontakt: {mail}",
        ],
      },
      {
        h: "Was die Seite nicht tut",
        body: [
          [
            "Keine Cookies und keine Statistik- oder Tracking-Dienste: Wir sehen nicht, wer Jahgenda besucht.",
            "Kein Konto, kein Login, keine Formulare, keine Werbung.",
            "Kein Standort: Die Seite fragt nie, wo du bist.",
            "Keine fremden Schriften, Skripte oder Bilder: Ausser der Karte kommt alles von jahgenda.ch.",
          ],
        ],
      },
      {
        h: "Was auf deinem Gerät bleibt",
        body: [
          "Damit die App sich etwas merkt, speichert sie es im Speicher deines Browsers (localStorage) – nur auf deinem Gerät:",
          [
            "Mein Plan: welche Shows du eingeplant hast, und seit wann eine davon nicht mehr in der Agenda steht (so räumt der Plan sich selbst auf).",
            "Deine Filter Wo und Was (Region, Art, Stil), wenn du sie geändert hast – nicht die Suche und nicht Wann.",
            "Deine Sprache, wenn du eine gewählt hast.",
            "Ob und wann der Hinweis zum Installieren der App kam, damit er nicht immer wieder erscheint.",
          ],
          "Für unterwegs ohne Netz legt die Seite ausserdem eine Kopie von sich selbst, der Agenda (Shows, Orte, Stile) und – sobald du die Karte geöffnet hast – der Kartenbibliothek in den Offline-Speicher des Browsers. Nur solange der Tab offen ist, merkt sie sich, wann sie sich zuletzt selbst aktualisiert hat.",
          "Nichts davon wird an uns oder an andere gesendet. Löschen kannst du es jederzeit: «Entfernen» in Mein Plan, «Zurücksetzen» bei den Filtern – oder alles auf einmal, indem du die Websitedaten von jahgenda.ch im Browser löschst oder die App entfernst.",
        ],
      },
      {
        h: "Wo die Seite liegt: GitHub",
        body: [
          `Jahgenda ist eine statische Website bei GitHub Pages (GitHub, Inc., USA). Die Seite, die Agenda und die Kalender-Dateien kommen von dort. Wie bei jeder Website erhält der Server dabei deine IP-Adresse und übliche technische Angaben (Browser, angefragte Datei). GitHub speichert die IP-Adresse jedes Besuchs zu Sicherheitszwecken; wir selbst haben keinen Zugriff darauf. Deine IP-Adresse kann so in die USA gelangen. Mehr dazu in der [Datenschutzerklärung von GitHub](${GITHUB}).`,
        ],
      },
      {
        h: "Die Karte",
        body: [
          `Erst wenn du die Karte öffnest, lädt die Seite die Kartenbibliothek Leaflet von unpkg.com (ausgeliefert über das weltweite Netz von Cloudflare) und die Kartenbilder von tile.openstreetmap.org (OpenStreetMap Foundation, Grossbritannien). Diese Dienste erhalten dann deine IP-Adresse, und OpenStreetMap sieht, welchen Kartenausschnitt du anschaust. Solange du die Karte nicht öffnest, kontaktiert die Seite keinen von ihnen. Siehe die [Datenschutzerklärung der OpenStreetMap Foundation](${OSMF}).`,
        ],
      },
      {
        h: "Wenn du etwas antippst",
        body: [
          "Einige Knöpfe führen zu anderen Diensten – nur wenn du sie antippst, und dann gelten deren Regeln:",
          [
            "«Tickets», «Infos beim Veranstalter» und die Links zu Clubs und Festivals öffnen deren Websites.",
            "«In meinen Kalender» öffnet den Google Kalender mit den Angaben der Show; auf iPhone, iPad und Mac geht stattdessen eine Kalenderdatei an deine Kalender-App.",
            "«Kalender abonnieren» gibt die Adresse unseres Kalenders an deine Kalender-App oder an Google Kalender; die holen ihn danach regelmässig bei GitHub ab.",
            "«Teilen» gibt den Link an das Teilen-Menü deines Geräts.",
          ],
        ],
      },
      {
        h: "Wenn du uns schreibst",
        body: [
          "Mails an {mail} leitet der Dienst ImprovMX (ImprovMX Inc., USA) an unser Postfach bei Gmail (Google) weiter. Wir verwenden deine Adresse und deine Nachricht nur, um dir zu antworten, und geben sie nicht weiter.",
        ],
      },
      {
        h: "Deine Rechte",
        body: [
          `Du kannst jederzeit fragen, welche Daten wir über dich haben – meist keine, ausser einer Mail von dir –, und verlangen, dass wir sie berichtigen oder löschen. Schreib einfach an {mail}. Du kannst dich auch an den [Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)](${EDOEB}) wenden.`,
        ],
      },
    ],
    updated: "Stand: {date}",
    back: "Zurück zur Agenda",
    home: "./",
  },

  fr: {
    title: "Protection des données",
    lead: "En bref : Jahgenda ne collecte aucune donnée sur toi. Pas de cookies, pas de pistage, pas de pub, pas de compte, pas de formulaire, pas de localisation.",
    sections: [
      {
        h: "Qui est responsable",
        body: [
          "Jahgenda est un projet de loisir non commercial, fait en Suisse. Les responsables au sens de la loi sur la protection des données (LPD) sont {responsible}.",
          "Contact : {mail}",
        ],
      },
      {
        h: "Ce que le site ne fait pas",
        body: [
          [
            "Pas de cookies ni de service de statistiques ou de pistage : nous ne voyons pas qui visite Jahgenda.",
            "Pas de compte, pas de login, pas de formulaire, pas de pub.",
            "Pas de localisation : le site ne te demande jamais où tu es.",
            "Pas de polices, de scripts ni d'images venus d'ailleurs : à part la carte, tout vient de jahgenda.ch.",
          ],
        ],
      },
      {
        h: "Ce qui reste sur ton appareil",
        body: [
          "Pour que l'app se souvienne de certaines choses, elle les enregistre dans la mémoire de ton navigateur (localStorage) – uniquement sur ton appareil :",
          [
            "Mon programme : les concerts que tu y as ajoutés, et depuis quand l'un d'eux n'est plus dans l'agenda (ainsi le programme se range tout seul).",
            "Tes filtres Où et Quoi (région, type, style), si tu les as changés – ni la recherche ni Quand.",
            "Ta langue, si tu en as choisi une.",
            "Si et quand l'aide pour installer l'app s'est affichée, pour qu'elle ne revienne pas sans cesse.",
          ],
          "Pour marcher sans réseau, le site garde aussi une copie de lui-même, de l'agenda (concerts, lieux, styles) et – dès que tu as ouvert la carte – de la bibliothèque de la carte dans le stockage hors ligne du navigateur. Tant que l'onglet reste ouvert seulement, il note quand il s'est mis à jour tout seul pour la dernière fois.",
          "Rien de tout cela n'est envoyé, ni à nous ni à d'autres. Tu peux l'effacer à tout moment : « Retirer » dans Mon programme, « Réinitialiser » pour les filtres – ou tout d'un coup en effaçant les données du site jahgenda.ch dans ton navigateur ou en supprimant l'app.",
        ],
      },
      {
        h: "Où le site est hébergé : GitHub",
        body: [
          `Jahgenda est un site statique hébergé par GitHub Pages (GitHub, Inc., États-Unis). Le site, l'agenda et les fichiers de calendrier viennent de là. Comme pour tout site web, le serveur reçoit ton adresse IP et les informations techniques habituelles (navigateur, fichier demandé). GitHub enregistre l'adresse IP de chaque visite pour des raisons de sécurité ; nous n'y avons pas accès. Ton adresse IP peut ainsi parvenir aux États-Unis. Plus d'infos dans la [déclaration de confidentialité de GitHub](${GITHUB}).`,
        ],
      },
      {
        h: "La carte",
        body: [
          `C'est seulement quand tu ouvres la carte que le site charge la bibliothèque Leaflet depuis unpkg.com (livrée par le réseau mondial de Cloudflare) et les images de la carte depuis tile.openstreetmap.org (OpenStreetMap Foundation, Royaume-Uni). Ces services reçoivent alors ton adresse IP, et OpenStreetMap voit quelle partie de la carte tu regardes. Tant que tu n'ouvres pas la carte, le site ne contacte aucun d'eux. Voir la [politique de confidentialité de l'OpenStreetMap Foundation](${OSMF}).`,
        ],
      },
      {
        h: "Quand tu touches un bouton",
        body: [
          "Certains boutons mènent à d'autres services – seulement si tu les touches, et ce sont alors leurs règles qui s'appliquent :",
          [
            "« Billets », « Infos chez l'organisateur » et les liens vers les clubs et les festivals ouvrent leurs sites.",
            "« Dans mon agenda » ouvre Google Agenda avec les infos du concert ; sur iPhone, iPad et Mac, c'est un fichier de calendrier qui va à ton app de calendrier.",
            "« S'abonner à l'agenda » donne l'adresse de notre calendrier à ton app de calendrier ou à Google Agenda ; ils viennent ensuite le chercher régulièrement chez GitHub.",
            "« Partager » donne le lien au menu de partage de ton appareil.",
          ],
        ],
      },
      {
        h: "Quand tu nous écris",
        body: [
          "Les e-mails à {mail} sont transférés par le service ImprovMX (ImprovMX Inc., États-Unis) vers notre boîte Gmail (Google). Nous utilisons ton adresse et ton message uniquement pour te répondre, et nous ne les transmettons à personne.",
        ],
      },
      {
        h: "Tes droits",
        body: [
          `Tu peux à tout moment demander quelles données nous avons sur toi – en général aucune, sauf un e-mail de ta part –, et nous demander de les corriger ou de les effacer. Écris simplement à {mail}. Tu peux aussi t'adresser au [Préposé fédéral à la protection des données et à la transparence (PFPDT)](${EDOEB}).`,
        ],
      },
    ],
    updated: "Version du {date}",
    back: "Retour à l'agenda",
    home: "./?lang=fr",
  },

  en: {
    title: "Privacy",
    lead: "In short: Jahgenda collects no data about you. No cookies, no tracking, no ads, no account, no forms, no location.",
    sections: [
      {
        h: "Who is responsible",
        body: [
          "Jahgenda is a non-commercial hobby project from Switzerland. Responsible under the Swiss Federal Act on Data Protection (FADP) are {responsible}.",
          "Contact: {mail}",
        ],
      },
      {
        h: "What the site does not do",
        body: [
          [
            "No cookies and no statistics or tracking services: we do not see who visits Jahgenda.",
            "No account, no login, no forms, no ads.",
            "No location: the site never asks where you are.",
            "No fonts, scripts or images from elsewhere: apart from the map, everything comes from jahgenda.ch.",
          ],
        ],
      },
      {
        h: "What stays on your device",
        body: [
          "So that the app remembers a few things, it keeps them in your browser's storage (localStorage) – on your device only:",
          [
            "My plan: the shows you planned, and since when one of them is no longer in the agenda (so the plan tidies itself up).",
            "Your Where and What filters (region, type, style), if you changed them – not the search and not When.",
            "Your language, if you picked one.",
            "Whether and when the tip to install the app was shown, so it does not keep coming back.",
          ],
          "To work without a connection, the site also keeps a copy of itself, of the agenda (shows, venues, styles) and – once you have opened the map – of the map library in the browser's offline storage. Only while the tab is open does it note when it last updated itself.",
          "None of this is sent to us or to anyone else. You can delete it at any time: “Remove” in My plan, “Reset” for the filters – or everything at once by clearing the site data of jahgenda.ch in your browser or removing the app.",
        ],
      },
      {
        h: "Where the site lives: GitHub",
        body: [
          `Jahgenda is a static website on GitHub Pages (GitHub, Inc., USA). The site, the agenda and the calendar files come from there. As with any website, the server receives your IP address and the usual technical details (browser, file requested). GitHub stores the IP address of every visit for security purposes; we have no access to it. Your IP address may thus reach the USA. More in [GitHub's privacy statement](${GITHUB}).`,
        ],
      },
      {
        h: "The map",
        body: [
          `Only when you open the map does the site load the map library Leaflet from unpkg.com (delivered through Cloudflare's worldwide network) and the map images from tile.openstreetmap.org (OpenStreetMap Foundation, United Kingdom). These services then receive your IP address, and OpenStreetMap sees which part of the map you look at. As long as you do not open the map, the site contacts none of them. See the [OpenStreetMap Foundation's privacy policy](${OSMF}).`,
        ],
      },
      {
        h: "When you tap something",
        body: [
          "Some buttons lead to other services – only when you tap them, and then their rules apply:",
          [
            "“Tickets”, “More info from the organiser” and the links to clubs and festivals open their websites.",
            "“Add to calendar” opens Google Calendar with the show's details; on an iPhone, iPad or Mac a calendar file goes to your calendar app instead.",
            "“Subscribe to the calendar” hands the address of our calendar to your calendar app or to Google Calendar, which then fetch it from GitHub regularly.",
            "“Share” hands the link to your device's share menu.",
          ],
        ],
      },
      {
        h: "When you write to us",
        body: [
          "Mail to {mail} is forwarded by the service ImprovMX (ImprovMX Inc., USA) to our Gmail mailbox (Google). We use your address and your message only to answer you, and we do not pass them on.",
        ],
      },
      {
        h: "Your rights",
        body: [
          `You can ask at any time what data we hold about you – usually none, except an e-mail from you – and have it corrected or deleted. Just write to {mail}. You can also turn to the [Federal Data Protection and Information Commissioner (FDPIC)](${EDOEB}).`,
        ],
      },
    ],
    updated: "Last updated: {date}",
    back: "Back to the agenda",
    home: "./?lang=en",
  },
};
