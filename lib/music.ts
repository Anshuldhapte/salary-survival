// Background music while you walk the city: a quiet lo-fi loop ("Lofi Hip Hop" by
// omfgdude on OpenGameArt, CC0). html5 mode streams it, so the game doesn't wait
// for the 1.2 MB file to download before it starts.

import { Howl } from "howler";

const VOLUME = 0.18; // well under the voices and sound effects

let track: Howl | null = null;
let muted = false;

export function startMusic() {
  if (typeof window === "undefined") return;
  if (!track) track = new Howl({ src: ["/music/lofi.mp3"], loop: true, html5: true, volume: 0 });
  if (!track.playing()) track.play();
  track.fade(track.volume(), muted ? 0 : VOLUME, 1500); // fade in, never start loud
}

export function stopMusic() {
  if (!track) return;
  const t = track;
  t.fade(t.volume(), 0, 800);
  t.once("fade", () => t.pause());
}

export function setMusicMuted(m: boolean) {
  muted = m;
  if (track?.playing()) track.volume(m ? 0 : VOLUME);
}
