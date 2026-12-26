// Game rules only: no DOM, no timers, no sound. The UI feeds elapsed time in
// through tick() and reads the state back out.

export const NEW_WORD_DELAY = 10_000;
const SLOW_TICK = 2000; // ms between ticks as a round starts
const FAST_TICK = 500; // ms between ticks as it ends

/** Time between ticks, given how far through the round we are (0 to 1). */
export function tickInterval(progress) {
  const p = Math.min(1, Math.max(0, progress));
  return SLOW_TICK * (FAST_TICK / SLOW_TICK) ** p;
}

/** The same items in a random order, never the order they came in. */
export function shuffled(items) {
  const order = items.map((_, i) => i);
  do {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (order.length > 1 && order.every((from, to) => from === to));
  return order.map((i) => items[i]);
}

/**
 * Seats run clockwise. With T teams there are 2T seats, and team i holds seats
 * i and i + T, so partners always face each other and the phone always moves
 * on to a different team.
 *
 * phase: 'break' (clocks stopped: before the start, after a round, after a team
 * is out) | 'playing' | 'over'
 */
export class Game {
  constructor({ teams, teamMs, roundMs, drawWord, firstSeat = 0 }) {
    this.teams = teams.map((t) => ({
      ...t,
      left: teamMs,
      out: false,
      score: 0,
      skipped: 0,
      byCategory: new Map(), // category name: words guessed
    }));
    this.teamMs = teamMs;
    this.roundMs = roundMs;
    this.drawWord = drawWord;
    this.round = 1;
    this.roundLeft = roundMs;
    this.seat = firstSeat;
    this.word = null;
    this.wordAge = 0;
    this.eliminated = []; // team indexes, first out first
    this.phase = 'break';
    // Why play is stopped. reason: 'start' | 'round' | 'out' (then team is who lost).
    this.stop = { reason: 'start', from: firstSeat };
  }

  get seatCount() {
    return this.teams.length * 2;
  }

  teamOf(seat) {
    return seat % this.teams.length;
  }

  playerAt(seat) {
    return this.teams[this.teamOf(seat)].players[seat < this.teams.length ? 0 : 1];
  }

  partnerSeat(seat) {
    return (seat + this.teams.length) % this.seatCount;
  }

  get team() {
    return this.teams[this.teamOf(this.seat)];
  }

  get winner() {
    return this.phase === 'over' ? this.teams.findIndex((t) => !t.out) : null;
  }

  /** Team indexes from winner to first eliminated. */
  get standings() {
    return [this.winner, ...this.eliminated.toReversed()];
  }

  get newWordIn() {
    return Math.max(0, NEW_WORD_DELAY - this.wordAge);
  }

  get roundProgress() {
    return 1 - this.roundLeft / this.roundMs;
  }

  /** Start, or carry on after a break: a fresh word, and the clocks run. */
  begin() {
    if (this.phase !== 'break') return;
    this.#deal();
    this.phase = 'playing';
  }

  /** The partner said it: the next team's word and clock start at once. */
  correct() {
    if (this.phase !== 'playing') return;
    const { team, word } = this;
    team.score += 1;
    team.byCategory.set(word.category, (team.byCategory.get(word.category) ?? 0) + 1);
    this.#nextSeat();
    this.#deal();
  }

  newWord() {
    if (this.phase !== 'playing' || this.newWordIn > 0) return false;
    this.team.skipped += 1;
    this.#deal();
    return true;
  }

  /** Advance the clocks. Returns 'out', 'round', 'over' or null. */
  tick(ms) {
    if (this.phase !== 'playing') return null;
    const team = this.team;
    const dt = Math.min(ms, team.left, this.roundLeft);
    team.left -= dt;
    this.roundLeft -= dt;
    this.wordAge += dt;

    const roundOver = this.roundLeft <= 0;
    if (roundOver && team.left > 0) {
      this.#nextRound();
      this.phase = 'break';
      this.stop = { reason: 'round', from: this.seat };
      return 'round';
    }
    if (team.left > 0) return null;

    team.out = true;
    this.eliminated.push(this.teamOf(this.seat));
    if (this.eliminated.length === this.teams.length - 1) {
      this.phase = 'over';
      return 'over';
    }
    if (roundOver) this.#nextRound();
    this.phase = 'break';
    this.stop = { reason: 'out', from: this.seat, team: this.teamOf(this.seat) };
    this.#nextSeat();
    return 'out';
  }

  #deal() {
    this.word = this.drawWord();
    this.wordAge = 0;
  }

  #nextRound() {
    this.round += 1;
    this.roundLeft = this.roundMs;
  }

  #nextSeat() {
    do {
      this.seat = (this.seat + 1) % this.seatCount;
    } while (this.team.out);
  }
}
