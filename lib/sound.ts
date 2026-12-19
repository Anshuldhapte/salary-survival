// Sound effects (audio-design skill). Taps, swipes, ticks, strikes and message pings are
// recorded sounds (see samples.ts); everything else is made in code with the Web Audio
// API, which is also the fallback when a recorded sound can't play.
//
// Mix: every sound -> SFX bus -> master (with headroom, so stacked sounds don't clip).
// The city's background (traffic hum, birds, rain) goes on its own quieter bus, so it
// never drowns out game sounds or voices (see "Ambience" at the end).
// Variation: each play shifts pitch by up to ±1 semitone and volume by up to ±2 dB,
// so repeated swipes don't sound like a machine gun.

import { playSample, type SampleName } from "./samples";
import { setMusicMuted } from "./music";

type Note = { freq: number; endFreq?: number; start: number; length: number; type: OscillatorType; gain: number };

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let ambBus: GainNode | null = null;
let muted = false;

/** Browsers only allow audio after a tap, so the context is made on first use. */
function bus(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0.5; // headroom: about -6 dB
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    ambBus = ctx.createGain();
    ambBus.gain.value = 0.35; // background sits well under the effects
    ambBus.connect(master);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return { ctx, out: sfxBus! };
}

export function setMuted(m: boolean) {
  muted = m;
  setMusicMuted(m);
  if (ambBus && ctx) ambBus.gain.setTargetAtTime(m ? 0 : 0.35, ctx.currentTime, 0.1);
}

/** Plays a list of short tones, with a little random pitch and volume variation. */
function play(notes: Note[]) {
  if (muted) return;
  const b = bus();
  if (!b) return;
  const pitch = 2 ** ((Math.random() * 2 - 1) / 12); // ±1 semitone
  const volume = 10 ** ((Math.random() * 4 - 2) / 20); // ±2 dB
  const now = b.ctx.currentTime;
  for (const n of notes) {
    const osc = b.ctx.createOscillator();
    const env = b.ctx.createGain();
    osc.type = n.type;
    const t0 = now + n.start;
    osc.frequency.setValueAtTime(n.freq * pitch, t0);
    if (n.endFreq) osc.frequency.exponentialRampToValueAtTime(n.endFreq * pitch, t0 + n.length);
    // Quick attack, smooth decay: no clicks at the start or end.
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(n.gain * volume, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.length);
    osc.connect(env).connect(b.out);
    osc.start(t0);
    osc.stop(t0 + n.length + 0.02); // stopped oscillators are freed automatically
  }
}

/** One function per game event, so screens never deal with frequencies. */
export const sfx = {
  coin: () => play([
    { freq: 988, start: 0, length: 0.08, type: "square", gain: 0.12 },
    { freq: 1319, start: 0.07, length: 0.25, type: "square", gain: 0.12 },
  ]),
  tap: () => sample("tap") || play([{ freq: 600, start: 0, length: 0.05, type: "triangle", gain: 0.15 }]),
  yes: () => sample("yes") || play([{ freq: 440, endFreq: 880, start: 0, length: 0.15, type: "triangle", gain: 0.25 }]),
  no: () => sample("no") || play([{ freq: 440, endFreq: 220, start: 0, length: 0.15, type: "triangle", gain: 0.25 }]),
  tick: () => sample("tick") || play([{ freq: 1500, start: 0, length: 0.03, type: "square", gain: 0.06 }]),
  strike: () => sample("strike") || play([
    { freq: 110, start: 0, length: 0.35, type: "sawtooth", gain: 0.25 },
    { freq: 104, start: 0, length: 0.35, type: "sawtooth", gain: 0.2 },
  ]),
  win: () => play([523, 659, 784, 1047].map((freq, i) => ({ freq, start: i * 0.1, length: 0.3, type: "triangle" as const, gain: 0.2 }))),
  ping: () => sample("ping") || play([
    { freq: 1175, start: 0, length: 0.09, type: "sine", gain: 0.18 },
    { freq: 1568, start: 0.08, length: 0.16, type: "sine", gain: 0.15 },
  ]),
  ring: () => play([0, 0.12, 0.24, 0.36].map((start) => ({ freq: 880, start, length: 0.1, type: "square" as const, gain: 0.07 }))),
  horn: () => play([
    { freq: 415, start: 0, length: 0.22, type: "square", gain: 0.05 },
    { freq: 523, start: 0, length: 0.22, type: "square", gain: 0.04 },
  ]),
  step: () => noiseBurst(0.05, 900, 0.12),
  lose: () => play([392, 330, 262].map((freq, i) => ({ freq, start: i * 0.15, length: 0.35, type: "triangle" as const, gain: 0.2 }))),
};

/** Plays a recorded sound unless muted. True means "handled" (also when muted). */
function sample(name: SampleName) {
  return muted || playSample(name);
}

/** A short burst of filtered noise: footsteps and other soft clicks. */
function noiseBurst(length: number, cutoff: number, gain: number) {
  if (muted) return;
  const b = bus();
  if (!b) return;
  const src = b.ctx.createBufferSource();
  src.buffer = noise(b.ctx, length);
  const filter = b.ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff * (0.8 + Math.random() * 0.4); // every step a little different
  const env = b.ctx.createGain();
  const now = b.ctx.currentTime;
  env.gain.setValueAtTime(gain, now);
  env.gain.exponentialRampToValueAtTime(0.0001, now + length);
  src.connect(filter).connect(env).connect(b.out);
  src.start(now);
}

/** White noise, made once per length and reused. */
const noiseCache = new Map<number, AudioBuffer>();
function noise(c: AudioContext, seconds: number) {
  const hit = noiseCache.get(seconds);
  if (hit) return hit;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseCache.set(seconds, buf);
  return buf;
}

// ---------- Ambience: the city's background sound ----------
// A low traffic hum (noise through a low-pass filter), birds that chirp now and then,
// the odd auto horn, and rain (brighter noise) when your mood turns the sky grey.

let ambience: { stop: () => void; setRain: (on: boolean) => void } | null = null;

export function startAmbience() {
  const b = bus();
  if (!b || ambience || !ambBus) return;
  const c = b.ctx;
  const loop = (cutoff: number, level: number) => {
    const src = c.createBufferSource();
    src.buffer = noise(c, 2);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    const g = c.createGain();
    g.gain.value = level;
    src.connect(f).connect(g).connect(ambBus!);
    src.start();
    return { src, g };
  };
  const traffic = loop(350, 0.5);
  const rain = loop(5000, 0);

  // Birds and horns at random moments, so the background never sounds like a loop.
  let timer: ReturnType<typeof setTimeout>;
  const later = () => {
    timer = setTimeout(() => {
      if (muted) return later();
      if (Math.random() < 0.75) chirp(c);
      else sfx.horn();
      later();
    }, 2500 + Math.random() * 5000);
  };
  later();

  ambience = {
    stop: () => {
      clearTimeout(timer);
      traffic.src.stop();
      rain.src.stop();
      ambience = null;
    },
    setRain: (on) => rain.g.gain.setTargetAtTime(on ? 0.35 : 0, c.currentTime, 1),
  };
}

export const stopAmbience = () => ambience?.stop();
export const setRain = (on: boolean) => ambience?.setRain(on);

/** Two or three quick rising whistles, like a small bird. */
function chirp(c: AudioContext) {
  if (!ambBus) return;
  const base = 2500 + Math.random() * 1500;
  const count = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < count; i++) {
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime + i * 0.12;
    o.type = "sine";
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.4, t + 0.07);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(ambBus);
    o.start(t);
    o.stop(t + 0.1);
  }
}
