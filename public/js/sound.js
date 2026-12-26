// Every sound is synthesised, so there are no audio files to load.

let ctx;
let noise;
export let muted = false;

function create() {
  const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioCtx) return;
  // Lets Safari play even when the iPhone's ring switch is on silent.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  ctx = new AudioCtx();
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

/** Call from a tap: phones only allow sound after one. */
export function unlock() {
  if (!ctx) create();
  if (ctx && ctx.state !== 'running') ctx.resume();
}

/**
 * Start again with fresh audio. Also call from a tap. After an interruption (a
 * locked screen, a call, another app) a phone can leave the old one silent
 * while still reporting that it is running.
 */
export function restart() {
  const old = ctx;
  create();
  unlock();
  if (old) setTimeout(() => old.close(), 1500); // let its last sound finish
}

export function setMuted(value) {
  muted = value;
}

function envelope(at, peak, length) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ctx.destination);
  return gain;
}

function tone(freq, delay, length, peak, type = 'sine', slideTo = freq) {
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  osc.connect(envelope(at, peak, length));
  osc.start(at);
  osc.stop(at + length);
}

const ready = () => ctx && !muted;

/** A clock tick: a click of noise over a short wooden knock. */
export function tick(isTock, urgency) {
  if (!ready()) return;
  const at = ctx.currentTime;
  const click = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  click.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = isTock ? 2400 : 3400;
  filter.Q.value = 3;
  click.connect(filter).connect(envelope(at, 0.5 + urgency * 0.4, 0.035));
  click.start(at);
  tone(isTock ? 620 : 880, 0, 0.06, 0.18 + urgency * 0.2, 'triangle');
}

export function correct() {
  if (!ready()) return;
  tone(660, 0, 0.18, 0.25);
  tone(990, 0.09, 0.3, 0.25);
}

export function roundEnd() {
  if (!ready()) return;
  for (const delay of [0, 0.28, 0.56]) tone(740, delay, 0.5, 0.35, 'triangle');
}

export function out() {
  if (!ready()) return;
  tone(330, 0, 0.45, 0.4, 'triangle', 220);
  tone(196, 0.4, 1, 0.45, 'triangle', 98);
}

export function win() {
  if (!ready()) return;
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 1.1 : 0.3, 0.28, 'triangle'));
}
