// Ask a CA at the chai stall (idea 5): the stall owner gives one tip from the team's
// small library, picked for your weakest habit right now. This is the simple
// tag-matching version of the MVP's RAG library; the AI version can replace it later.

import library from "@/data/library.json";
import { SETTINGS } from "@/lib/engine/settings";
import type { GameState } from "@/lib/engine/types";

export type Tip = { id: string; tags: string[]; text: string; source: string; url: string };
const TIPS = library as Tip[];

/** Which topic matters most for this player now (first match wins). */
export function weakSpot(s: GameState): string {
  if (s.month >= SETTINGS.story.scamMonth && s.history.some((h) => h.cardId === SETTINGS.story.scamId && h.accepted)) return "scam";
  if (s.debt > 0) return "debt";
  if (s.month === SETTINGS.story.scamMonth) return "scam";
  if (s.emergencyFund < SETTINGS.essentialsPerMonth) return "emergency";
  if (s.jars.sip === 0) return "sip";
  return s.happiness < SETTINGS.lowHappiness ? "happy" : "budget";
}

/** A tip for the weak spot; `nth` lets the player ask again for a different one. */
export function tipFor(s: GameState, nth = 0): Tip {
  const matches = TIPS.filter((t) => t.tags.includes(weakSpot(s)));
  const pool = matches.length ? matches : TIPS;
  return pool[nth % pool.length];
}
