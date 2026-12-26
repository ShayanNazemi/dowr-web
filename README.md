# یه دور دیگه!
# (Ye Dowr-e Dige!)

Called "One more round!" in English. A pass-the-phone word game, in English and Farsi, for 4, 6, 8 or 10 players around a table.

    npm start        # then scan the QR code with your phone
    npm test         # rules and word list checks

Play online at https://shayannazemi.github.io/dowr-web/. Every push to `master` runs the tests, then publishes `public` there.

Needs Node 20 or newer; nothing to install. Use another port with `PORT=8080 npm start`.

- `public/words.en.json`, `public/words.fa.json`: the English and Farsi phrases. Add to a category or make a new one, then refresh.
- `public/js/i18n.js`: every text in the app, in both languages.
- `public/js/engine.js`: the rules (turns, clocks, rounds, eliminations), with no interface code.
- `public/js/app.js`: screens and controls. `table.js` draws the circle, `sound.js` makes the sounds.
- `public/css/style.css`: colors are at the top. Team colors are `COLORS` in `app.js`, with their names in `i18n.js`.

Fonts (Readex Pro, Vazirmatn) are under the SIL Open Font License; NoSleep.js and qrcode-generator are MIT. Licenses sit beside the files.
(This repo is written by Claud Opus 5.6)