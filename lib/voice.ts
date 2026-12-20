// Characters speak (Web Speech API): the browser reads lines out loud with its own
// voices, so there are no audio files to download. Respects the mute setting; if the
// browser has no speech, the game just stays silent.
//
// Why it sounded bad before: phones list many voices, and the first "en-IN" one is often
// an old robotic engine, and big pitch changes made it worse. Now we score every voice,
// prefer the natural-sounding ones (Google, Neural, Natural, Enhanced...), keep pitch
// changes small, and speak at a comfortable volume.

export type Speaker = "Mom" | "Rohan" | "Venkatesh uncle" | "Priya from HR" | "Stranger" | "Raju";

// Small changes only: pitch 0.9–1.1 still sounds human, beyond that it turns cartoonish.
// female = prefer a female-sounding voice when the phone offers one.
const VOICES: Record<Speaker, { pitch: number; rate: number; female: boolean }> = {
  Mom: { pitch: 1.05, rate: 0.95, female: true },
  Rohan: { pitch: 1.0, rate: 1.05, female: false },
  "Venkatesh uncle": { pitch: 0.9, rate: 0.92, female: false },
  "Priya from HR": { pitch: 1.05, rate: 1.0, female: true },
  Stranger: { pitch: 0.95, rate: 1.1, female: false }, // a bit fast and pushy, like a scam call
  Raju: { pitch: 0.95, rate: 0.97, female: false },
};

const VOLUME = 0.7; // speech was louder than the music and effects; this sits under them

const FEMALE = /female|woman|zira|heera|neerja|swara|veena|aditi|kajal|priya|samantha|karen|moira|tessa|fiona|victoria|susan|sonia|libby|aria|jenny/i;
const MALE = /\bmale\b|\bman\b|ravi|hemant|prabhat|madhur|rishi|david|mark|daniel|alex|fred|guy|ryan|thomas|george/i;

let muted = false;
export const setVoiceMuted = (m: boolean) => {
  muted = m;
  if (m && typeof window !== "undefined") window.speechSynthesis?.cancel();
};

/** How good a voice is likely to sound: natural engines first, Indian English preferred. */
function score(v: SpeechSynthesisVoice): number {
  let s = 0;
  if (/natural|neural|online|enhanced|premium|wavenet/i.test(v.name)) s += 40;
  if (/google/i.test(v.name)) s += 25; // Chrome and Android's Google voices are clear
  if (v.lang === "en-IN" || /india/i.test(v.name)) s += 20;
  else if (/^en-(GB|AU|IE|ZA)/.test(v.lang)) s += 8;
  else if (v.lang.startsWith("en")) s += 5;
  else return -1; // not English at all
  if (/espeak|compact|novelty|whisper|bad news|bells|zarvox|trinoids|albert|jester|bubbles/i.test(v.name)) s -= 60; // joke and robot voices
  return s;
}

/** The best voice for this character; voices load late on some phones, so re-read each time. */
function pickVoice(female: boolean): SpeechSynthesisVoice | undefined {
  const all = window.speechSynthesis.getVoices().filter((v) => score(v) >= 0);
  const fit = (v: SpeechSynthesisVoice) => (female ? (FEMALE.test(v.name) ? 10 : MALE.test(v.name) ? -10 : 0) : MALE.test(v.name) ? 10 : FEMALE.test(v.name) ? -10 : 0);
  return all.sort((a, b) => score(b) + fit(b) - (score(a) + fit(a)))[0];
}

// Some browsers fill the voice list only after this event: touching it early makes them load.
if (typeof window !== "undefined" && window.speechSynthesis) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices());
}

/** Text that reads well aloud: "₹4,500" becomes "4,500 rupees", not "rupees 4,500". */
function forSpeech(text: string): string {
  return text.replace(/₹\s?([\d,]+(?:\.\d+)?)(k)?/gi, (_m, n, k) => `${n}${k ? " thousand" : ""} rupees`).replace(/₹/g, "rupees ");
}

/**
 * Says a line in a character's voice. Normally it cuts off whatever was being said;
 * queue = true waits for it instead (for several chat messages in a row).
 */
export function speak(text: string, who: Speaker, queue = false) {
  if (muted || typeof window === "undefined" || !window.speechSynthesis) return;
  const style = VOICES[who];
  const u = new SpeechSynthesisUtterance(forSpeech(text));
  const v = pickVoice(style.female);
  if (v) u.voice = v;
  u.lang = v?.lang ?? "en-IN";
  u.pitch = style.pitch;
  u.rate = style.rate;
  u.volume = VOLUME;
  if (!queue) window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export const stopSpeaking = () => {
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
};
