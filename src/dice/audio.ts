// Dice-table transients only. No samples, backing track, or greeting-card audio dependencies.
import { createPlaybackLease } from "../audio-session";
const playback = createPlaybackLease();
export type DiceEffect = 'roll' | 'settle' | 'critical-success' | 'critical-failure' | 'claim' | 'tap';

let enabled = true;
let context: AudioContext | undefined;
let output: GainNode | undefined;
let generation = 0;
const pendingResumes = new Set<() => void>();
const voices = new Set<AudioBufferSourceNode>();

function audioType(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

export function isDiceAudioAvailable(): boolean {
  return typeof audioType() === 'function';
}

function inUserGesture(): boolean {
  const event = window.event;
  return navigator.userActivation?.isActive === true ||
    (!!event?.isTrusted && /^(?:pointerup|pointerdown|mouseup|mousedown|click|touchend|keydown)$/.test(event.type));
}

function releaseIfIdle() {
  if (voices.size === 0 && pendingResumes.size === 0) playback.release();
}
function onVisibility() { if (!visible()) silence(); }
function silence() {
  generation++;
  try { if (context && output) output.gain.value = 0; } catch { /* Context was interrupted. */ }
  for (const voice of voices) {
    voice.onended = null;
    try { voice.stop(); voice.disconnect(); } catch { /* Already ended. */ }
  }
  voices.clear();
  for (const cancel of pendingResumes) cancel();
  playback.release();
}

export function setDiceAudioEnabled(value: boolean): void {
  if (!value) silence();
  enabled = value;
}

function visible() {
  return typeof document !== 'undefined' && !document.hidden;
}

function openContext(): AudioContext | undefined {
  if (context) return context;
  const Audio = audioType();
  if (!Audio || !inUserGesture()) return undefined;
  // Request the native playback category before opening an actual sound on iOS.
  playback.acquire();
  const next = new Audio();
  const master = next.createGain();
  master.gain.value = 0;
  master.connect(next.destination);
  context = next;
  output = master;
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', silence);
  return next;
}

type Impact = { at: number; force: number; edge: number; body: number };
const between = (min: number, max: number) => min + (max - min) * Math.random();
const hit = (at: number, force: number, edge = 1, body = 1): Impact => ({ at, force, edge, body });

// Timings accelerate as the die loses height; timbre shifts as successive faces strike the wood.
function score(effect: DiceEffect): Impact[] {
  switch (effect) {
    case 'roll': {
      const hits: Impact[] = [];
      let at = 0;
      let interval = between(.124, .148);
      for (let n = 0; n < 8; n++) {
        hits.push(hit(at, Math.pow(.84, n) * between(.83, 1), between(.86, 1.18)));
        if (n === 1 || n === 3) hits.push(hit(at + between(.012, .023), .23, 1.25, .65));
        at += interval * between(.82, 1.16);
        interval *= .84;
      }
      return hits;
    }
    case 'settle': return [hit(0, .61, .83, 1.15), hit(.034, .26, .95, .76)];
    case 'critical-success': return [hit(.047, .5, 1.65, .56), hit(.123, .39, 1.44, .68), hit(.156, .22, 1.72, .6)];
    case 'critical-failure': return [hit(.052, .65, .54, 1.48), hit(.129, .18, .64, .95)];
    case 'claim': return [hit(0, .29, .70, .7), hit(.047, .43, .9, .8), hit(.115, .29, 1.23, .6)];
    case 'tap': return [hit(0, .27, .88, .68)];
  }
}

// A die corner's dry transient excites two short, damped, inharmonic resonances:
// the tabletop and the hard die. The rushing noise decays in milliseconds, not a continuous hiss.
function render(ctx: AudioContext, effect: DiceEffect): AudioBuffer {
  const strikes = score(effect);
  const rate = ctx.sampleRate;
  const decay = .124;
  const buffer = ctx.createBuffer(1, Math.ceil((Math.max(...strikes.map(s => s.at)) + decay) * rate), rate);
  const data = buffer.getChannelData(0);
  for (const s of strikes) {
    const start = Math.round(s.at * rate);
    const count = Math.min(Math.floor(decay * rate), data.length - start);
    const boardHz = between(215, 310) / Math.sqrt(s.body);
    const cornerHz = between(950, 1570) * s.edge;
    const omega = 2 * Math.PI / rate;
    const boardStep = omega * boardHz;
    const cornerStep = omega * cornerHz;
    const boardFall = Math.exp(-1 / (rate * .017 * s.body));
    const cornerFall = Math.exp(-1 / (rate * .0049));
    const tickFall = Math.exp(-1 / (rate * .0024));
    let board = .54 * s.body, corner = .53 * s.edge, tick = .72 * Math.sqrt(s.edge), previous = 0;
    for (let i = 0; i < count; i++) {
      const noise = between(-1, 1);
      const envelope = Math.min(1, i / (rate * .00055));
      data[start + i] += s.force * envelope * (board * Math.sin(i * boardStep) +
        corner * Math.sin(i * cornerStep) + tick * (.67 * noise + .33 * previous));
      board *= boardFall; corner *= cornerFall; tick *= tickFall; previous = noise;
    }
  }
  return buffer;
}

function play(ctx: AudioContext, effect: DiceEffect, token: number) {
  if (!enabled || !visible() || token !== generation || ctx.state !== 'running' || !output) return;
  playback.acquire();
  if (voices.size >= 4) {
    const oldest = voices.values().next().value;
    if (oldest) { oldest.onended = null; try { oldest.stop(); oldest.disconnect(); } catch { /* Ended already. */ } voices.delete(oldest); }
  }
  const voice = ctx.createBufferSource();
  voice.buffer = render(ctx, effect);
  voice.connect(output);
  output.gain.value = .25;
  voices.add(voice);
  voice.onended = () => { try { voice.disconnect(); } catch { /* Already detached. */ } voices.delete(voice); releaseIfIdle(); };
  try { voice.start(); } catch (error) {
    voice.onended = null; voice.disconnect(); voices.delete(voice); releaseIfIdle(); throw error;
  }
}

// An initial roll/claim/tap is called from the actual interaction; delayed result sounds
// use the same previously unlocked context. Never prompt for autoplay or play on page load.
export function playDiceEffect(effect: DiceEffect): void {
  if (!enabled || !visible()) return;
  try {
    const ctx = openContext();
    if (!ctx) return;
    const token = generation;
    if (ctx.state === 'running') {
      play(ctx, effect, token);
      releaseIfIdle();
    } else if (inUserGesture()) {
      playback.acquire();
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(deadline);
        pendingResumes.delete(finish);
        releaseIfIdle();
      };
      // A refused autoplay/resume must not hold the native audio category.
      const deadline = window.setTimeout(finish, 1500);
      pendingResumes.add(finish);
      try {
        void ctx.resume().then(() => { if (!settled) play(ctx, effect, token); }).catch(() => {}).finally(finish);
      } catch { finish(); }
    } else releaseIfIdle();
  } catch { releaseIfIdle(); /* Missing/blocked audio must never interrupt a roll. */ }
}

function dispose() {
  silence();
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
  if (typeof window !== 'undefined') window.removeEventListener('pagehide', silence);
  const old = context;
  context = undefined;
  output = undefined;
  if (old && old.state !== 'closed') void old.close().catch(() => {});
}
if (import.meta.hot) import.meta.hot.dispose(dispose);