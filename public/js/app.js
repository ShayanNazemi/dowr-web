import { Deck } from './deck.js';
import { Game, NEW_WORD_DELAY, shuffled, tickInterval } from './engine.js';
import { setLanguage, t } from './i18n.js';
import * as sound from './sound.js';
import { Table } from './table.js';
import { stayUpdated } from './update.js';

const $ = (id) => document.getElementById(id);

// Names for these are in i18n.js, in the same order.
const COLORS = ['#e2546b', '#35b98a', '#5b92ea', '#e8b04a', '#a77be6', '#de7e47', '#f0a3be', '#3fc0cc'];
const PLAYER_COUNTS = [4, 6, 8, 10];
const MAX_TEAMS = 5;
const LOW_TIME = 15_000;
const TAP_GUARD = 800; // ms a new word ignores taps, so a double tap can't score it
const SWAP_AT = 250; // ms into the shuffle spin when the names change
const PASS_CUE = 4000; // ms the "pass to" cue stays up

const clock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return t.num(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
};

/* ---------- Settings, remembered between visits ---------- */

const settings = {
  lang: 'fa',
  players: 4,
  teamSec: 180,
  roundSec: 90,
  colors: [0, 1, 2, 3, 4], // index into COLORS for each team
  categories: { en: {}, fa: {} }, // name: true or false, where the player changed it
  names: Array(MAX_TEAMS).fill(null).map(() => ['', '']), // [team][partner]
};
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('yedowr.settings')));
} catch {
  // Nothing saved, or storage is blocked: keep the defaults.
}
const save = () => {
  try {
    localStorage.setItem('yedowr.settings', JSON.stringify(settings));
  } catch {
    // Storage is blocked: settings last until the page closes.
  }
};

const teamCount = () => settings.players / 2;
const teamColor = (team) => ({ hex: COLORS[settings.colors[team]], name: t.colors[settings.colors[team]] });
const seatTeam = (seat) => seat % teamCount();
const seatSide = (seat) => (seat < teamCount() ? 0 : 1);
const seatName = (seat) => settings.names[seatTeam(seat)][seatSide(seat)].trim();
const playerName = (seat) => seatName(seat) || t.player(seat + 1);
const seatText = (seat) => (seatName(seat) ? [...seatName(seat)][0].toUpperCase() : t.num(seat + 1));

/* ---------- Screens ---------- */

const screens = [...document.querySelectorAll('.screen')];
const show = (id) => screens.forEach((s) => (s.hidden = s.id !== id));

const tables = {};
for (const id of ['menu', 'seats', 'game', 'break', 'over']) tables[id] = new Table($(`${id}-table`));
tables.menu.setSeats(Array.from({ length: 10 }, (_, i) => ({ color: COLORS[i % 5] })));

/* ---------- Setup ---------- */

let coloring = 0; // team whose color is being chosen

function toggles(root, items, onPick) {
  root.replaceChildren(...items.map(({ text = '', label, color, pressed }, i) => {
    const b = document.createElement('button');
    b.textContent = text;
    if (label) b.setAttribute('aria-label', label);
    if (color) b.style.setProperty('--team', color);
    b.setAttribute('aria-pressed', pressed);
    b.addEventListener('click', () => {
      onPick(i);
      save();
      renderSetup();
      root.children[i]?.focus({ preventScroll: true });
    });
    return b;
  }));
}

function renderSetup() {
  toggles($('player-count'), PLAYER_COUNTS.map((n) => ({
    text: t.num(n), label: t.playerCount(n), pressed: n === settings.players,
  })), (i) => {
    settings.players = PLAYER_COUNTS[i];
    coloring = Math.min(coloring, teamCount() - 1);
  });

  toggles($('team-chips'), Array.from({ length: teamCount() }, (_, i) => ({
    text: t.num(i + 1), label: t.teamLabel(i + 1, teamColor(i).name), color: teamColor(i).hex, pressed: i === coloring,
  })), (i) => (coloring = i));

  toggles($('palette'), COLORS.map((hex, i) => ({
    label: t.colors[i], color: hex, pressed: settings.colors[coloring] === i,
  })), (i) => {
    // Swap if another team already has this color, so no two teams match.
    const holder = settings.colors.indexOf(i);
    if (holder >= 0) settings.colors[holder] = settings.colors[coloring];
    settings.colors[coloring] = i;
  });

  for (const row of document.querySelectorAll('.stepper')) {
    const value = settings[row.dataset.setting];
    row.querySelector('output').textContent = clock(value * 1000);
    row.querySelector('[data-dir="-1"]').disabled = value <= row.dataset.min;
    row.querySelector('[data-dir="1"]').disabled = value >= row.dataset.max;
  }
  $('total').textContent =
    t.total(teamCount(), clock(settings.teamSec * 1000), clock(teamCount() * settings.teamSec * 1000));
  $('category-count').textContent = t.chosen(chosenCategories().size, categories[settings.lang].length);
}

for (const row of document.querySelectorAll('.stepper')) {
  row.addEventListener('click', (e) => {
    const button = e.target.closest('[data-dir]');
    if (!button) return;
    const { setting, step, min, max } = row.dataset;
    settings[setting] = Math.min(+max, Math.max(+min, settings[setting] + step * button.dataset.dir));
    save();
    renderSetup();
  });
}

/* ---------- Categories ---------- */

const categories = {}; // per language, from the word files, without empty ones

// Everything is on until switched off, except adult categories.
const isChosen = ({ name, adult }) => settings.categories[settings.lang][name] ?? !adult;
const chosenCategories = () => new Set(categories[settings.lang].filter(isChosen).map((c) => c.name));
// Keeps the plus sign in front of the number in Farsi too.
const categoryLabel = (name) => (name.startsWith('+') ? `\u2066${name}\u2069` : name);

function choose(category, on) {
  settings.categories[settings.lang][category.name] = on;
}

function renderCategories() {
  const list = categories[settings.lang];
  const none = !list.some(isChosen);
  $('category-list').replaceChildren(...list.map((category) => {
    const button = document.createElement('button');
    const count = document.createElement('small');
    count.textContent = t.num(category.words.length);
    button.append(categoryLabel(category.name), count);
    button.classList.toggle('adult', !!category.adult);
    button.setAttribute('aria-pressed', isChosen(category));
    button.addEventListener('click', () => {
      choose(category, !isChosen(category));
      const at = list.indexOf(category);
      renderCategories();
      $('category-list').children[at].focus({ preventScroll: true });
    });
    return button;
  }));
  $('categories-note').textContent = none ? t.pickOne : t.categoriesNote;
  $('categories-done').disabled = none;
  $('categories-back').disabled = none;
  $('all-categories').textContent = allChosen() ? t.clearAll : t.selectAll;
  if (!none) save(); // so a game can never be left without words
}

// "All" leaves adult categories alone: those are only ever switched on by hand.
const allChosen = () => categories[settings.lang].every((c) => c.adult || isChosen(c));

$('all-categories').addEventListener('click', () => {
  const on = !allChosen();
  for (const c of categories[settings.lang]) if (!on || !c.adult) choose(c, on);
  renderCategories();
});

/* ---------- Seating ---------- */

let naming = 0; // seat being named

function openSeats() {
  naming = 0;
  tables.seats.turned = 0;
  tables.seats.setSeats(
    Array.from({ length: settings.players }, (_, i) => ({ color: teamColor(seatTeam(i)).hex })),
    (i) => {
      naming = i;
      renderSeats();
      $('name').focus({ preventScroll: true });
    },
  );
  renderSeats();
  show('seats');
}

function renderSeats() {
  tables.seats.seats.forEach((el, i) => {
    const label = document.createElement('span');
    label.textContent = seatName(i);
    el.replaceChildren(seatText(i), label);
    el.setAttribute('aria-label', `${t.seat(i + 1, teamColor(seatTeam(i)).name)}, ${playerName(i)}`);
  });
  tables.seats.highlight(naming);
  $('shuffle').disabled = tables.seats.seats.filter((_, i) => seatName(i)).length < 2;
  $('seats-table').style.setProperty('--team', teamColor(seatTeam(naming)).hex);
  $('name-label').textContent = t.seat(naming + 1, teamColor(seatTeam(naming)).name);
  $('name').placeholder = t.player(naming + 1);
  if ($('name').value !== settings.names[seatTeam(naming)][seatSide(naming)]) {
    $('name').value = settings.names[seatTeam(naming)][seatSide(naming)];
  }
}

$('name').addEventListener('input', () => {
  settings.names[seatTeam(naming)][seatSide(naming)] = $('name').value;
  save();
  renderSeats();
});
$('name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  naming = (naming + 1) % settings.players;
  renderSeats();
  $('name').focus({ preventScroll: true });
});

// Seats keep their team color, so moving the names also mixes the teams.
$('shuffle').addEventListener('click', () => {
  const names = tables.seats.seats.map((_, i) => settings.names[seatTeam(i)][seatSide(i)]);
  shuffled(names).forEach((name, i) => (settings.names[seatTeam(i)][seatSide(i)] = name));
  save();
  $('name').blur(); // puts the keyboard away, so the table is in view
  tables.seats.spin();
  setTimeout(renderSeats, SWAP_AT);
});

/* ---------- Keep the screen on ---------- */

// The browser's own wake lock needs HTTPS, which a laptop server doesn't have,
// so NoSleep falls back to playing a tiny silent video.
const noSleep = new NoSleep();
if (noSleep.noSleepVideo) {
  noSleep.noSleepVideo.id = 'keep-awake';
  noSleep.noSleepVideo.setAttribute('aria-hidden', 'true');
  document.body.prepend(noSleep.noSleepVideo);
}
const keepAwake = (on) => {
  const lock = noSleep._wakeLock;
  if (on && lock && !lock.released) return; // a second lock would never be released
  if (on) Promise.resolve(noSleep.enable()).catch(() => {});
  else noSleep.disable();
};

/* ---------- Game ---------- */

const decks = {}; // one per language
let game;
let running = false;
let lastFrame = 0;
let tickPhase = 0;
let tock = false;
let shownAt = 0;
let cueLeft = 0;
let clockEls = [];

function startGame() {
  game = new Game({
    teams: Array.from({ length: teamCount() }, (_, i) => ({
      ...teamColor(i),
      players: [playerName(i), playerName(i + teamCount())],
    })),
    teamMs: settings.teamSec * 1000,
    roundMs: settings.roundSec * 1000,
    drawWord: () => decks[settings.lang].draw(chosenCategories()),
    firstSeat: Math.floor(Math.random() * settings.players),
  });

  clockEls = game.teams.map((team) => {
    const el = document.createElement('div');
    el.className = 'clock';
    el.style.setProperty('--team', team.hex);
    el.innerHTML = '<small></small><b></b><i></i>';
    el.firstChild.textContent = team.name;
    return el;
  });
  $('clocks').replaceChildren(...clockEls);
  for (const id of ['game', 'break', 'over']) tables[id].turned = 0;

  showBreak();
}

function seatDots() {
  return Array.from({ length: game.seatCount }, (_, i) => ({
    color: game.teams[game.teamOf(i)].hex,
    text: seatText(i),
    out: game.teams[game.teamOf(i)].out,
  }));
}

/** Biggest size at which the text sits inside the circle without breaking a word. */
function fit(el, max = 60) {
  const room = el.parentElement.clientWidth;
  const range = document.createRange();
  range.selectNodeContents(el);
  for (let size = max; size >= 16; size -= 1) {
    el.style.fontSize = `${size}px`;
    const { width, height } = range.getBoundingClientRect();
    if (el.scrollWidth <= el.clientWidth && Math.hypot(width, height) <= room * 0.86 && height <= room * 0.5) return;
  }
}

/** The clocks are stopped: before the start, after a round, or after a team is out. */
function showBreak() {
  running = false;
  const { reason, from, team: outTeam } = game.stop;
  const { seat, team } = game;
  const isOut = reason === 'out';
  const holder = game.playerAt(seat);

  $('banner').classList.toggle('out', isOut);
  if (isOut) {
    const lost = game.teams[outTeam];
    $('banner').style.setProperty('--out', lost.hex);
    $('banner-title').textContent = t.teamOut(lost.name);
    $('banner-text').textContent = t.timeUp(...lost.players);
  } else if (reason === 'start') {
    $('banner-title').textContent = t.goesFirst(team.name);
    $('banner-text').textContent = t.eachHas(clock(game.teamMs));
  } else {
    $('banner-title').textContent = t.roundOver(game.round - 1);
    $('banner-text').textContent = t.wordGone;
  }

  $('break').style.setProperty('--team', team.hex);
  $('pass-label').textContent = reason === 'round' ? t.staysWith : t.passTo;
  $('pass-name').textContent = holder;
  $('pass-team').textContent = t.team(team.name);
  $('pass-roles').textContent = t.roles(holder, game.playerAt(game.partnerSeat(seat)));
  $('continue').textContent = isOut ? t.continue : t.startRound(game.round);

  // The same row of clocks as in the game. At the start they are all still full.
  $('break').prepend($('clocks'));
  $('clocks').hidden = reason === 'start';
  renderClocks();

  show('break');
  fit($('pass-name'), 56);
  tables.break.setSeats(seatDots());
  tables.break.turnTo(from, false);
  tables.break.turnTo(seat);
}

function showWord() {
  $('category').textContent = categoryLabel(game.word.category);
  $('phrase').textContent = game.word.text;
  fit($('phrase'));
  shownAt = performance.now();
}

/** Put the current team on the game screen. passed: the phone is changing hands. */
function showTurn(passed) {
  const { seat, team } = game;
  $('game').style.setProperty('--team', team.hex);
  $('guesser').textContent = t.guesses(game.playerAt(game.partnerSeat(seat)));
  cueLeft = passed ? PASS_CUE : 0;
  renderCue();
  tables.game.turnTo(seat, passed);
  showWord();
  renderClocks();
}

function renderCue() {
  const name = game.playerAt(game.seat);
  $('turn').classList.toggle('cue', cueLeft > 0);
  $('turn').textContent = cueLeft > 0 ? t.passToName(name) : t.explains(name);
}

/** Start the game, or carry on after a break. */
function play() {
  if (game.phase !== 'break') return;
  game.begin();
  sound.restart();
  keepAwake(true); // every time, because switching apps stops it
  $('game').prepend($('clocks'));
  $('clocks').hidden = false;
  show('game');
  tables.game.setSeats(seatDots());
  showTurn(false);
  run();
}

function run() {
  if (running) return;
  running = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

function frame(now) {
  if (!running) return;
  const dt = Math.max(0, now - lastFrame);
  lastFrame = Math.max(lastFrame, now);

  const event = game.tick(dt);
  if (event === 'round') sound.roundEnd();
  if (event === 'out') sound.out();
  if (event === 'over') return showWinner();
  if (event) return showBreak();

  tickPhase += dt / tickInterval(game.roundProgress);
  if (tickPhase >= 1) {
    tickPhase %= 1;
    tock = !tock;
    sound.tick(tock, game.roundProgress);
  }
  if (cueLeft > 0) {
    cueLeft -= dt;
    if (cueLeft <= 0) renderCue();
  }
  renderClocks();
  requestAnimationFrame(frame);
}

function renderClocks() {
  game.teams.forEach((team, i) => {
    const el = clockEls[i];
    const active = team === game.team;
    el.classList.toggle('active', active);
    el.classList.toggle('out', team.out);
    el.classList.toggle('low', active && team.left < LOW_TIME);
    el.children[1].textContent = team.out ? t.out : clock(team.left);
    el.children[2].style.setProperty('--left', team.left / game.teamMs);
  });
  tables.game.setRing(1 - game.roundProgress);
  $('round-label').textContent = t.roundEnds(game.round, clock(game.roundLeft));

  const wait = game.newWordIn;
  $('new-word').disabled = wait > 0;
  $('new-word').style.setProperty('--ready', 1 - wait / NEW_WORD_DELAY);
  $('new-word').lastElementChild.textContent = wait > 0 ? t.newWordIn(Math.ceil(wait / 1000)) : t.newWord;
}

const element = (tag, ...children) => {
  const el = document.createElement(tag);
  el.append(...children);
  return el;
};

/** One team's result, which opens to show its words by category. */
function standingRow({ hex, players, score, skipped, byCategory }) {
  const summary = element('summary', element('span', t.pair(...players)), element('b', t.words(score)));
  summary.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#i-down"/></svg>');
  const details = element('details', summary);
  if (byCategory.size) {
    const most = [...byCategory].sort((a, b) => b[1] - a[1]);
    details.append(element('ul', ...most.map(([name, n]) => element('li', categoryLabel(name), ' ', element('b', t.num(n))))));
  }
  details.append(element('p', t.skipped(skipped)));
  details.name = 'standings'; // opening one closes the others
  details.addEventListener('toggle', () => {
    if (details.open) details.scrollIntoView({ block: 'nearest' });
  });
  const row = element('li', details);
  row.style.setProperty('--team', hex);
  return row;
}

function showWinner() {
  running = false;
  sound.win();
  keepAwake(false);
  const team = game.teams[game.winner];
  $('over').style.setProperty('--team', team.hex);
  $('win-team').textContent = team.name;
  $('win-names').textContent = t.pair(...team.players);
  $('win-time').textContent = t.timeLeft(clock(team.left));
  $('standings').replaceChildren(...game.standings.map((i) => standingRow(game.teams[i])));
  show('over');
  fit($('win-team'), 56);
  tables.over.setSeats(seatDots());
  tables.over.turnTo(game.winner, false);
}

$('continue').addEventListener('click', play);
$('stage').addEventListener('click', () => {
  if (!running || performance.now() - shownAt < TAP_GUARD) return;
  game.correct();
  sound.correct();
  navigator.vibrate?.(40);
  showTurn(true);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('flash').animate({ opacity: [0.85, 0] }, { duration: 450, easing: 'ease-out' });
  }
});
$('new-word').addEventListener('click', () => {
  if (running && game.newWord()) {
    showWord();
    renderClocks();
  }
});

/* ---------- Pause ---------- */

const pauseMenu = $('pause-menu');

function pause() {
  if (!running) return;
  running = false;
  renderSound();
  $('restart').textContent = t.restart;
  $('quit').textContent = t.quit;
  $('restart').classList.remove('confirming');
  $('quit').classList.remove('confirming');
  pauseMenu.showModal();
}

function renderSound() {
  $('sound').textContent = sound.muted ? t.soundOff : t.soundOn;
  $('sound').setAttribute('aria-pressed', !sound.muted);
}

/** Ends the game, so ask for a second tap first. */
function onConfirmed(button, question, action) {
  button.addEventListener('click', () => {
    if (!button.classList.contains('confirming')) {
      button.textContent = t[question];
      button.classList.add('confirming');
      return;
    }
    game = null;
    pauseMenu.close();
    action();
  });
}

$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', () => pauseMenu.close());
// Also covers Escape and the Android back gesture.
pauseMenu.addEventListener('close', () => {
  if (game?.phase === 'playing' && !$('game').hidden) {
    shownAt = performance.now();
    run();
  }
});
$('sound').addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  renderSound();
});
onConfirmed($('restart'), 'restartConfirm', startGame);
onConfirmed($('quit'), 'quitConfirm', () => {
  keepAwake(false);
  show('menu');
});
// A locked phone or a switch to another app stops the clocks too.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else if (game && game.phase !== 'over') keepAwake(true);
});

/* ---------- Language ---------- */

function useLanguage(lang) {
  settings.lang = lang;
  setLanguage(lang);
  for (const b of $('languages').children) b.setAttribute('aria-pressed', b.dataset.lang === lang);
}
$('languages').addEventListener('click', (e) => {
  const { lang } = e.target.dataset;
  if (!lang) return;
  useLanguage(lang);
  save();
});
useLanguage(settings.lang);

/* ---------- Navigation ---------- */

$('to-setup').addEventListener('click', () => {
  renderSetup();
  show('setup');
});
$('setup-back').addEventListener('click', () => show('menu'));
$('to-categories').addEventListener('click', () => {
  renderCategories();
  show('categories');
});
for (const id of ['categories-back', 'categories-done']) {
  $(id).addEventListener('click', () => {
    renderSetup();
    show('setup');
  });
}
$('to-seats').addEventListener('click', openSeats);
$('seats-back').addEventListener('click', () => show('setup'));
$('start-game').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);
$('over-menu').addEventListener('click', () => show('menu'));
document.addEventListener('click', sound.unlock, { capture: true });

// Only from the main menu, so a game or half-typed names are never lost.
stayUpdated(() => !$('menu').hidden);

try {
  await Promise.all(['en', 'fa'].map(async (lang) => {
    const res = await fetch(`words.${lang}.json`);
    if (!res.ok) throw new Error(`words.${lang}.json: HTTP ${res.status}`);
    categories[lang] = (await res.json()).categories.filter((c) => c.words.length);
    decks[lang] = new Deck(categories[lang], globalThis.localStorage, `yedowr.seen.${lang}`);
  }));
} catch (err) {
  console.error(err);
  document.querySelector('#menu .tagline').textContent = t.loadError;
  $('to-setup').disabled = true;
}
