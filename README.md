# یه دور دیگه! (Ye Dowr-e Dige!)

**One more round!** is a pass-the-phone word game for 4, 6, 8 or 10 players around a table, in Farsi and English.

**[Play it now](https://shayannazemi.github.io/dowr-web/)** on any phone. There's nothing to install.

Inspired by the much-loved Iranian game Dowr ([dowr.ir](https://dowr.ir)). This is an independent fan project with its own name, design and word lists, and it isn't affiliated with the original.

## How to play

1. Split into teams of two. Partners sit face to face.
2. A word appears. Explain it to your partner without saying it.
3. When they say it, tap the screen and pass the phone. The next team's word and clock start right away.
4. Stuck? You can switch to a new word after 10 seconds.
5. Only the team holding the phone loses time. When a team's clock reaches zero, it's out.
6. The last team with time left wins. The results show each team's words by category, and how many it skipped.

A random team starts each game.

The game also stops for a break at the end of each round and shows how much time every team has left. The ticking speeds up as the break gets closer. You choose the time per team, the round length and the team colors, and you can shuffle the names to draw random teams.

## Run it on your computer

You need Node 20 or newer. There are no packages to install.

    npm start        # then scan the QR code with your phone
    npm test         # checks the rules and the word lists

Your phone must be on the same Wi-Fi. To use another port, run `PORT=8080 npm start`.

## Add your own words

Edit `public/words.fa.json` (903 phrases) or `public/words.en.json` (264 phrases), then refresh the page. You can add to a category or create a new one. Players choose which categories to use when they set up a game; empty ones stay hidden, and any marked `"adult": true` start switched off. Keep phrases to three words or fewer, with no repeats; `npm test` checks both.

## Find your way around

| File | What it does |
|---|---|
| `public/js/engine.js` | The rules: turns, clocks, rounds and eliminations |
| `public/js/app.js` | Screens and controls, and the team colors (`COLORS`) |
| `public/js/i18n.js` | Every text in the app, in both languages |
| `public/js/table.js` | The circle and its seats |
| `public/js/sound.js` | The ticking and other sounds |
| `public/js/update.js` | Loads the newest version when the game opens |
| `public/css/style.css` | The design, with the main colors at the top |
| `server.js` | The local server and its QR code |

Every push to `master` runs the tests, then publishes `public` to GitHub Pages.

## Credits

- Code written by Claude Opus 5.6.
- Fonts: Readex Pro and Vazirmatn, under the SIL Open Font License.
- Libraries: NoSleep.js and qrcode-generator, under the MIT License.
