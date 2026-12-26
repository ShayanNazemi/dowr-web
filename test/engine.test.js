import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Deck } from '../public/js/deck.js';
import { Game, shuffled, tickInterval } from '../public/js/engine.js';
import { TEXT } from '../public/js/i18n.js';

const make = (teamCount = 2, teamMs = 60_000, roundMs = 45_000) => {
  let n = 0;
  return new Game({
    teams: Array.from({ length: teamCount }, (_, i) => ({ players: [`${i}a`, `${i}b`] })),
    teamMs,
    roundMs,
    drawWord: () => ({ text: `word ${++n}` }),
  });
};
const run = (game, ms, step = 16) => {
  for (let t = 0; t < ms; t += step) {
    const event = game.tick(Math.min(step, ms - t));
    if (event) return event;
  }
  return null;
};

test('partners face each other and the phone visits every seat in order', () => {
  for (const teams of [2, 3, 4, 5]) {
    const g = make(teams);
    const order = [];
    g.begin();
    for (let i = 0; i < teams * 2; i++) {
      assert.equal(g.teamOf(g.seat), g.teamOf(g.partnerSeat(g.seat)));
      assert.equal(Math.abs(g.seat - g.partnerSeat(g.seat)), teams);
      order.push(g.playerAt(g.seat));
      g.correct();
    }
    assert.equal(new Set(order).size, teams * 2);
    assert.equal(g.seat, 0);
  }
});

test("a correct answer starts the next team's word and clock at once", () => {
  const g = make();
  assert.equal(g.stop.reason, 'start');
  run(g, 5000);
  assert.equal(g.teams[0].left, 60_000, 'nothing runs before the start');
  g.begin();
  run(g, 5000);
  const word = g.word;
  g.correct();
  assert.equal(g.phase, 'playing');
  assert.notEqual(g.word, word);
  assert.equal(g.newWordIn, 10_000);
  run(g, 3000);
  assert.deepEqual(g.teams.map((t) => t.left), [55_000, 57_000]);
  assert.equal(g.roundLeft, 37_000);
});

test('new word unlocks after 10 seconds, every time', () => {
  const g = make();
  g.begin();
  run(g, 9900);
  assert.equal(g.newWord(), false);
  run(g, 100);
  assert.equal(g.newWord(), true);
  assert.equal(g.word.text, 'word 2');
  assert.equal(g.newWord(), false);
  run(g, 10_000);
  assert.equal(g.newWord(), true);
  assert.equal(g.team.score, 0);
});

test('round end keeps the holder and spent time, and deals a new word', () => {
  const g = make();
  g.begin();
  run(g, 30_000);
  g.correct();
  const word = g.word;
  assert.equal(run(g, 60_000), 'round');
  assert.equal(g.phase, 'break');
  assert.equal(g.seat, 1);
  assert.equal(g.round, 2);
  assert.equal(g.teams[1].left, 45_000);
  assert.equal(g.roundLeft, 45_000);
  g.begin();
  assert.notEqual(g.word, word);
});

test('a team at zero is out and its seats are skipped until one team remains', () => {
  const g = make(3, 20_000, 45_000);
  g.begin();
  assert.equal(run(g, 30_000), 'out');
  assert.equal(g.stop.team, 0);
  assert.equal(g.roundLeft, 25_000);
  const seats = [];
  g.begin();
  for (let i = 0; i < 4; i++) {
    seats.push(g.seat);
    g.correct();
  }
  assert.deepEqual(seats, [1, 2, 4, 5]);
  assert.equal(run(g, 30_000), 'over');
  assert.equal(g.winner, 2);
  assert.deepEqual(g.standings, [2, 1, 0]);
});

test('team and round running out together: the team is out and a new round is ready', () => {
  const g = make(3, 30_000, 30_000);
  g.begin();
  assert.equal(run(g, 30_000), 'out');
  assert.equal(g.round, 2);
  assert.equal(g.roundLeft, 30_000);
});

test('shuffling keeps every name and always changes the order', () => {
  const names = ['a', 'b', 'c', 'd'];
  const firsts = new Set();
  for (let i = 0; i < 500; i++) {
    const mixed = shuffled(names);
    assert.notDeepEqual(mixed, names);
    assert.deepEqual(mixed.toSorted(), names);
    firsts.add(mixed[0]);
  }
  assert.equal(firsts.size, 4);
  assert.deepEqual(names, ['a', 'b', 'c', 'd']);
});

test('counts guessed words by category and skipped words, per team', () => {
  const words = [['a', 'x'], ['b', 'y'], ['c', 'x'], ['d', 'x'], ['e', 'y']].map(([text, category]) => ({ text, category }));
  const g = new Game({ teams: [{ players: ['1', '2'] }, { players: ['3', '4'] }], teamMs: 60_000, roundMs: 45_000, drawWord: () => words.shift(), firstSeat: 3 });
  assert.equal(g.teamOf(g.seat), 1, 'starts where told');
  g.begin();
  g.correct(); // team 1: a
  assert.equal(g.seat, 0, 'and carries on round the table');
  run(g, 10_000);
  g.newWord(); // team 0 skips b
  g.correct(); // team 0: c
  g.correct(); // team 1: d
  assert.deepEqual([...g.teams[1].byCategory], [['x', 2]]);
  assert.deepEqual([...g.teams[0].byCategory], [['x', 1]]);
  assert.deepEqual(g.teams.map((team) => [team.score, team.skipped]), [[1, 1], [2, 0]]);
});

test('ticks go from one every 2 seconds to two every second', () => {
  assert.equal(tickInterval(0), 2000);
  assert.equal(tickInterval(1), 500);
  for (let p = 0; p < 1; p += 0.1) assert.ok(tickInterval(p) > tickInterval(p + 0.1));
});

test('the deck never repeats until every word is used, even across games', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const cats = [{ name: 'x', words: ['a', 'b', 'c', 'd'] }];
  const x = new Set(['x']);
  const first = new Deck(cats, storage, 'k');
  const drawn = [first.draw(x).text, first.draw(x).text];
  const second = new Deck(cats, storage, 'k');
  drawn.push(second.draw(x).text, second.draw(x).text);
  assert.deepEqual(drawn.sort(), ['a', 'b', 'c', 'd']);
  assert.ok(second.draw(x));
});

test('the deck deals only from the chosen categories, and refills only those', () => {
  const deck = new Deck([{ name: 'x', words: ['a', 'b'] }, { name: 'y', words: ['c'] }], null, 'k');
  assert.equal(deck.draw(new Set(['y'])).text, 'c');
  for (let i = 0; i < 20; i++) assert.equal(deck.draw(new Set(['x'])).category, 'x');
  assert.ok(deck.seen.has('c'));
  assert.equal(deck.draw(new Set(['y'])).text, 'c', 'a one-word category can repeat');
});

for (const lang of ['en', 'fa']) {
  test(`words.${lang}.json: unique phrases, three words at most`, () => {
    const { categories } = JSON.parse(readFileSync(new URL(`../public/words.${lang}.json`, import.meta.url)));
    const words = categories.flatMap((c) => c.words);
    const adult = new Set(categories.filter((c) => c.adult).flatMap((c) => c.words)); // may be longer
    const least = { en: 200, fa: 764 }[lang];
    assert.ok(words.length >= least, `only ${words.length}`);
    const seen = new Set();
    for (const w of words) {
      // Ignore spaces and half-spaces, so two spellings of one phrase count as a repeat.
      const key = w.toLowerCase().replace(/[\s\u200c]/g, '');
      assert.ok(!seen.has(key), `duplicate: ${w}`);
      seen.add(key);
      if (!adult.has(w)) assert.ok(w.split(' ').length <= 3, `too long: ${w}`);
      // Arabic yeh and kaf look almost right but are the wrong letters in Persian.
      if (lang === 'fa') assert.match(w, /^(?!.*[يك])[\u0600-\u06ff\u200c ]+$/);
    }
  });
}

test('both languages define the same texts', () => {
  assert.deepEqual(Object.keys(TEXT.fa).sort(), Object.keys(TEXT.en).sort());
  assert.equal(TEXT.fa.colors.length, TEXT.en.colors.length);
});
