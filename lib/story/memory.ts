// Characters remember (idea 4): the next time you meet someone, they mention
// your last decision with them. Plain lookup, no AI.

import memories from "@/data/memories.json";
import type { Card, GameState } from "@/lib/engine/types";

const LINES = memories as Record<string, { accepted: string; declined: string }>;

/** What this character says first, or null if you haven't decided anything with them yet. */
export function memoryLine(character: Card["character"], history: GameState["history"], cards: Card[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    const card = cards.find((c) => c.id === h.cardId);
    if (card?.character !== character) continue;
    const line = LINES[h.cardId];
    return line ? (h.accepted ? line.accepted : line.declined) : null;
  }
  return null;
}

/** Things your character wears, from cards you accepted (e.g. the sneakers). */
export function wearing(history: GameState["history"], cards: Card[]): string[] {
  return cards.filter((c) => c.wear && history.some((h) => h.cardId === c.id && h.accepted)).map((c) => c.wear!);
}
