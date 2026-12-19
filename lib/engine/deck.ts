// The card deck: shuffle the Level 1 cards once per run, then deal 2 a month.
// No card repeats within a run (12 cards, 8 are dealt over 4 months).
// Cards are plain data (data/cards-level1.json); this file only orders them.

import { SETTINGS } from "./settings";
import { seededRng } from "./rng";
import type { Card } from "./types";

/**
 * Shuffles a copy of the cards with Fisher–Yates: each card swaps with one at or
 * before it (index 0..i inclusive), which gives every order the same chance.
 */
export function shuffle(cards: Card[], rng: () => number): Card[] {
  const deck = [...cards];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** The whole run's deck for a seed. Same seed → same deck, every time. */
export const deckForSeed = (cards: Card[], seed: number) => shuffle(cards, seededRng(seed));

/** The cards for a given month (1-based) from an already shuffled deck. */
export function cardsForMonth(deck: Card[], month: number): Card[] {
  const n = SETTINGS.level1.cardsPerMonth;
  return deck.slice((month - 1) * n, month * n);
}
