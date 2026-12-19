// The AI Event Director, code half. Plain TypeScript (no React, no network), so the
// test script can check it.
//
// Split of work (the core rule of the game):
//  - CODE (this file) reads the player's habits, picks the weak spot to aim at, sets the
//    cost range, and checks every card the AI writes: shape, length, and money clamped.
//  - The AI (app/api/director) only writes the words: who asks, the one-line ask, the
//    button labels and the lesson.
// A reply that fails the check is retried once, then the hand-written cards are used.

import { SETTINGS } from "./settings";
import type { Card, GameState } from "./types";

const D = SETTINGS.director;

export type WeakSpot = keyof typeof D.costRange;
export type Character = Card["character"];
export const CHARACTERS: Character[] = ["Rohan", "Mom", "Venkatesh uncle", "Priya from HR"];

/** What the Director is told to aim at this month. Decided by code, not the AI. */
export type Target = {
  weakSpot: WeakSpot;
  why: string; // plain words for the prompt, e.g. "said yes to 5 of 6 asks"
  cost: [number, number]; // what saying yes may cost (₹)
  tags: string[]; // library tags to pull tips from (RAG)
  count: number; // how many cards to write
};

/** One past decision, in words, so the AI can write callbacks ("You skipped Goa..."). */
export type PastChoice = { character: Character; text: string; accepted: boolean; month: number };

/**
 * Picks the habit to aim at, most urgent first:
 * debt > a thin emergency fund > saying yes to everything > lonely > (default) lifestyle creep.
 */
export function pickTarget(state: GameState, past: PastChoice[]): Target {
  const count = SETTINGS.level1.cardsPerMonth;
  const make = (weakSpot: WeakSpot, why: string, tags: string[]): Target => ({
    weakSpot,
    why,
    cost: [...D.costRange[weakSpot]] as [number, number],
    tags,
    count,
  });
  const yes = past.filter((p) => p.accepted).length;
  const bufferMonths = state.emergencyFund / SETTINGS.essentialsPerMonth;

  if (state.debt > 0) return make("debt", `owes ₹${Math.round(state.debt)} with interest running`, ["debt"]);
  if (past.length >= 3 && yes / past.length >= 0.7) return make("yes-to-everything", `said yes to ${yes} of ${past.length} asks`, ["budget", "debt"]);
  if (bufferMonths < 1) return make("thin-buffer", `emergency fund covers ${bufferMonths.toFixed(1)} months`, ["emergency"]);
  if (state.happiness < 45 || (past.length >= 3 && yes / past.length <= 0.25))
    return make("isolation", `mood ${state.happiness}/100, said no to ${past.length - yes} of ${past.length}`, ["happy", "budget"]);
  return make("lifestyle-creep", "doing fine, so tempt them to spend more", ["sip", "budget"]);
}

/** The shape the AI must reply in. `{cost}` in the text is replaced by code with the clamped cost. */
export type DraftCard = {
  character: string;
  text: string;
  acceptLabel: string;
  cost: number;
  acceptHappiness: number;
  declineLabel: string;
  declineHappiness: number;
  lesson: string;
};

/** JSON Schema for the reply, sent to the AI as its required output format. */
export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          character: { type: "string", enum: CHARACTERS },
          text: { type: "string" },
          acceptLabel: { type: "string" },
          cost: { type: "integer" },
          acceptHappiness: { type: "integer" },
          declineLabel: { type: "string" },
          declineHappiness: { type: "integer" },
          lesson: { type: "string" },
        },
        required: ["character", "text", "acceptLabel", "cost", "acceptHappiness", "declineLabel", "declineHappiness", "lesson"],
        additionalProperties: false,
      },
    },
  },
  required: ["cards"],
  additionalProperties: false,
} as const;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const clamp = (v: number, [lo, hi]: readonly [number, number] | readonly number[]) => Math.min(hi, Math.max(lo, v));
const isStr = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Formats a cost the way the cards do: ₹12k, ₹2,500. */
export const costWords = (n: number) => (n >= 10_000 && n % 1_000 === 0 ? `₹${n / 1_000}k` : `₹${n.toLocaleString("en-IN")}`);

/**
 * Checks the AI's reply and turns it into real cards, or returns null if anything is wrong.
 * Rules:
 *  - exactly target.count cards, each from the known cast;
 *  - text of maxWords or fewer, with no numbers or ₹ of its own (the only amount allowed is
 *    the {cost} placeholder, so the text always matches the money code applies);
 *  - no links, no OTP talk (the scam is code's job, at the bus stop);
 *  - money and happiness are clamped to the ranges code set, never trusted.
 */
export function checkCards(reply: unknown, target: Target, month: number): Card[] | null {
  const list = (reply as { cards?: unknown })?.cards;
  if (!Array.isArray(list) || list.length !== target.count) return null;
  const cards: Card[] = [];
  for (const [i, raw] of list.entries()) {
    const c = raw as Partial<DraftCard>;
    if (!CHARACTERS.includes(c.character as Character)) return null;
    if (![c.text, c.acceptLabel, c.declineLabel, c.lesson].every(isStr)) return null;
    if (![c.cost, c.acceptHappiness, c.declineHappiness].every(isInt)) return null;
    const text = c.text!.trim();
    const bare = text.replaceAll("{cost}", "");
    if (words(text) > D.maxWords || /[0-9₹]/.test(bare) || /https?:|www\.|\botp\b|password|\bpin\b/i.test(text)) return null;
    if (c.acceptLabel!.length > D.maxLabelChars || c.declineLabel!.length > D.maxLabelChars) return null;
    if (words(c.lesson!) > D.maxLessonWords) return null;

    const step = D.costStep;
    const cost = Math.round(clamp(Math.abs(c.cost!), target.cost) / step) * step;
    cards.push({
      id: `ai-m${month}-${i}`,
      character: c.character as Character,
      text: text.replaceAll("{cost}", costWords(cost)),
      accept: { label: c.acceptLabel!.trim(), money: -cost, happiness: clamp(Math.round(c.acceptHappiness!), D.acceptHappiness) },
      decline: { label: c.declineLabel!.trim(), money: 0, happiness: clamp(Math.round(c.declineHappiness!), D.declineHappiness) },
      lesson: c.lesson!.trim(),
    });
  }
  return cards;
}

/** A saved card is only trusted if it still has the full shape (used when loading saves). */
export function isCard(v: unknown): v is Card {
  const c = v as Card;
  return (
    !!c &&
    isStr(c.id) &&
    CHARACTERS.includes(c.character) &&
    isStr(c.text) &&
    isStr(c.lesson) &&
    [c.accept, c.decline].every((e) => !!e && isStr(e.label) && isInt(e.money) && isInt(e.happiness))
  );
}

/** The Director's cards for a month, if it wrote any (they're kept in the run so a resume replays them). */
export const aiCardsForMonth = (state: GameState, month: number) => state.aiCards.filter((c) => c.id.startsWith(`ai-m${month}-`));
