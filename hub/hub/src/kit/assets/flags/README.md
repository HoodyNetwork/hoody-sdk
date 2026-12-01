# Country flag font

`TwemojiCountryFlags.woff2` draws the country flags of the web Hub (`countryFlag`, `kit/flag.ts`) on every system,
Windows included, where the system fonts show a flag as two letters. `kit/base.css` declares it for the regional
indicators only (U+1F1E6-1F1FF), and each font stack in `kit/tokens.css` names it after its first face.

- **Source:** the npm package `country-flag-emoji-polyfill` 0.1.10 (`dist/TwemojiCountryFlags.woff2`), by TalkJS,
  https://github.com/talkjs/country-flag-emoji-polyfill. Only the font is used, never the package's script.
- **Bytes:** as published, unchanged. SHA-256
  `9f04f14429bb6a9f415c7a4dd902a918d7e81a4f7526c415496fdb063954e3b8`, 78,292 bytes (`kit/flagFont.test.ts` pins both).
- **What it draws:** 258 of the 259 flags in Unicode's list: each ISO 3166-1 country plus AC, CP, DG, EA, EU, IC, TA,
  UN and XK. Not CQ (Sark, in Unicode's flag list): it draws as two letters.
- **Licence:** the flag art is Twemoji (Twitter, Inc and other contributors, https://github.com/twitter/twemoji),
  CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Changes to the art: built into a colour font (Mozilla's
  Twemoji build) and cut to the flags (TalkJS); the Hub uses that file unchanged. The package's code and build are MIT,
  Copyright (c) 2022 TalkJS. Both texts: `LICENSE.md` beside this file. hoody-sdk's `THIRD-PARTY-NOTICES.md` names it
  too.
- **To update it:** replace the file with a newer release of the same package, as published, and update the hash and
  size here and in the test.
