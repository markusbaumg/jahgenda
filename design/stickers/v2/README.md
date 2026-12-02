# Stickers v2: the 12 candidate designs (2 Dec 2026)

The owners found the first stickers (`../sticker-*.pdf`) too weak, so these are 12 new designs in four
directions, all in the site's Anton lettering and colours. **None is chosen yet** (#105; QR: «not yet»).
Kept here so the files survive; once a design is picked, it gets final print files (vector PDF, 3 mm bleed,
an A4 test sheet), and the rest can go.

Each design has an artwork file (`.svg`, `.pdf`) and a cut-line version (`*-cutline.*`) on a 56 × 56 mm
canvas: 50 mm trim plus 3 mm bleed. The generator scripts are in `*/src/` (their paths point to a scratch
folder: notes, not a build). `designs.json` has each direction's idea, QR, fonts and print notes, and the
three jury reviews.

| ID | Name                         | Shape     | QR  | Files                                    |
| -- | ---------------------------- | --------- | --- | ---------------------------------------- |
| P1 | Soundclash                   | round     | –   | `poster/a-soundclash-round-50.*`         |
| P2 | Tanzplakat                   | square    | –   | `poster/b-tanzplakat-square-50.*`        |
| P3 | Ticket                       | square    | yes | `poster/c-ticket-square-50.*`            |
| S1 | Single                       | round     | –   | `soundsystem/A-single-round-50.*`        |
| S2 | Box                          | square    | –   | `soundsystem/B-box-square-50.*`          |
| S3 | Dubplate                     | round     | yes | `soundsystem/C-dubplate-round-50-qr.*`   |
| K1 | Chrüz (die-cut cross)        | die-cut   | –   | `cross/cross-diecut.*`                   |
| K2 | Rund «Jah weiss»             | round     | –   | `cross/cross-round.*` (`-plain` without the line) |
| K3 | Fahne                        | square    | –   | `cross/cross-square.*` (`-qr` with a QR) |
| T1 | JAH / GENDA.CH               | round     | –   | `type/type-a-round-jah.*`                |
| T2 | «Jah weiss, wo's lauft.»     | square    | –   | `type/type-b-square-claim.*`             |
| T3 | Mit QR                       | square    | yes | `type/type-c-square-qr.*`                |

Jury favourites: T2 (brand, 8.5/10), P1 (street, 8/10), K1 (print, 8/10).
