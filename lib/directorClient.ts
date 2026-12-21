// Browser side of the AI Event Director: asks the server route for next month's cards.
// Never throws and never waits forever: any problem means null, and the game simply
// uses the hand-written cards for that month.

import { SETTINGS } from "./engine/settings";
import { isCard, type PastChoice } from "./engine/director";
import type { Card, GameState } from "./engine/types";

/** The player's decisions so far, in words (looked up from every card the run has seen). */
export function pastChoices(state: GameState, known: Card[]): PastChoice[] {
  const byId = new Map([...known, ...state.aiCards].map((c) => [c.id, c]));
  return state.history.flatMap((h) => {
    const card = byId.get(h.cardId);
    return card ? [{ character: card.character, text: card.text, accepted: h.accepted, month: h.month }] : [];
  });
}

/** Next month's AI cards, or null (no key, offline, slow, or a reply that failed the check). */
export async function fetchDirectorCards(state: GameState, month: number, known: Card[]): Promise<Card[] | null> {
  try {
    const res = await fetch("/api/director", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ month, state, past: pastChoices(state, known) }),
      signal: AbortSignal.timeout(SETTINGS.director.timeoutMs * 2 + 2_000), // two tries on the server, plus the trip
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { cards: unknown };
    // Check again here: the browser trusts nothing it didn't check itself.
    const cards = Array.isArray(data.cards) ? data.cards.filter(isCard) : [];
    return cards.length === SETTINGS.level1.cardsPerMonth ? cards : null;
  } catch {
    return null;
  }
}
