// Characters speak (Web Speech API): the browser reads lines out loud with its own
// voices, so there are no audio files to download. Each character gets a pitch and
// speed, and an Indian English voice is used when the phone has one.
// Respects the mute setting. If the browser has no speech, the game just stays silent.

export type Speaker = "Mom" | "Rohan" | "Venkatesh uncle" | "Priya from HR" | "Stranger" | "Raju";

// pitch 0–2 (1 = normal), rate 0.1–10 (1 = normal)
const VOICES: Record<Speaker, { pitch: number; rate: number }> = {
  Mom: { pitch: 1.3, rate: 0.95 },
  Rohan: { pitch: 1.0, rate: 1.15 },
  "Venkatesh uncle": { pitch: 0.7, rate: 0.9 },
  "Priya from HR": { pitch: 1.2, rate: 1.05 },
  Stranger: { pitch: 0.85, rate: 1.2 }, // fast and pushy, like a scam call
  Raju: { pitch: 0.9, rate: 1.0 },
};

let muted = false;
export const setVoiceMuted = (m: boolean) => {
  muted = m;
  if (m && typeof window !== "undefined") window.speechSynthesis?.cancel();
};

/** Picks the best available voice: Indian English first, then any English. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const all = window.speechSynthesis.getVoices();
  return all.find((v) => v.lang === "en-IN") ?? all.find((v) => v.lang.startsWith("en"));
}

/**
 * Says a line in a character's voice. Normally it cuts off whatever was being said;
 * queue = true waits for it instead (for several chat messages in a row).
 */
export function speak(text: string, who: Speaker, queue = false) {
  if (muted || typeof window === "undefined" || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text.replace(/₹/g, "rupees "));
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? "en-IN";
  u.pitch = VOICES[who].pitch;
  u.rate = VOICES[who].rate;
  if (!queue) window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export const stopSpeaking = () => {
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
};
