// Recorded UI sounds (Kenney "Interface Sounds", CC0) played with howler.js, which handles
// the mobile "audio only after a tap" rule and plays the same sound over itself.
//
// The files are .ogg. A browser that can't play ogg (older iPhones) gets the synthesized
// sound from sound.ts instead, so every event always makes some noise.

import { Howl, Howler } from "howler";

export type SampleName = "tap" | "yes" | "no" | "tick" | "strike" | "ping";

const VOLUME: Record<SampleName, number> = { tap: 0.5, yes: 0.6, no: 0.5, tick: 0.25, strike: 0.8, ping: 0.6 };

const loaded = new Map<SampleName, Howl>();

/** Plays a recorded sound. Returns false if it can't (no ogg support), so the caller can fall back. */
export function playSample(name: SampleName): boolean {
  if (typeof window === "undefined" || !Howler.codecs("ogg")) return false;
  let howl = loaded.get(name);
  if (!howl) {
    howl = new Howl({ src: [`/sfx/${name}.ogg`], volume: VOLUME[name] });
    loaded.set(name, howl);
  }
  howl.rate(0.95 + Math.random() * 0.1); // a little variation, so repeats don't sound robotic
  howl.play();
  return true;
}

/** Load the sounds early (after the first tap), so the first swipe isn't silent. */
export function preloadSamples() {
  if (typeof window === "undefined" || !Howler.codecs("ogg")) return;
  for (const name of Object.keys(VOLUME) as SampleName[]) {
    if (!loaded.has(name)) loaded.set(name, new Howl({ src: [`/sfx/${name}.ogg`], volume: VOLUME[name] }));
  }
}
