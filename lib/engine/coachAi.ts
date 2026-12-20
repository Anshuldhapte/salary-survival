// The AI month-end coach, code half. Plain TypeScript, so the test script can check it.
//
// Split of work:
//  - CODE gathers this month's facts (what you said yes or no to, what you borrowed, strikes,
//    the score), picks the point to make (the rule-based line in coach.ts), picks the library
//    tags for the tips, and checks the AI's line before showing it.
//  - The AI rewrites the point as one line about THIS player's month, and names the tip it
//    used, which the screen shows as a "Source: RBI" chip.
// If the AI is off, slow, or its line fails the check, the rule-based line stays.

import { SETTINGS } from "./settings";
import type { Card, GameState, MonthReport } from "./types";

const C = SETTINGS.coach;

/** Everything the coach may talk about, all decided by code. */
export type CoachFacts = {
  month: number;
  choices: { who: Card["character"]; text: string; answer: "yes" | "no" | "too slow" }[];
  borrowed: number;
  overspent: number; // spent past the Wants jar this month
  interest: number;
  strikes: string[];
  scoreBefore: number;
  scoreAfter: number;
  happiness: number;
  emergencyMonths: number; // how many months of essentials the emergency fund covers
  sipStreak: number;
  debt: number;
  point: string; // the rule-based coach line: the message the AI must keep
};

export function coachFacts(state: GameState, report: MonthReport, cards: Card[]): CoachFacts {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return {
    month: report.month,
    choices: report.choices.flatMap((ch) => {
      const card = byId.get(ch.cardId);
      if (!card) return []; // e.g. the bus-stop scam, which is reported as a strike instead
      return [{ who: card.character, text: card.text, answer: ch.timedOut ? "too slow" : ch.accepted ? "yes" : "no" }];
    }),
    borrowed: Math.round(report.borrowed),
    overspent: Math.round(report.overspent),
    interest: Math.round(report.interest),
    strikes: report.strikes,
    scoreBefore: report.scoreBefore,
    scoreAfter: report.scoreAfter,
    happiness: state.happiness,
    emergencyMonths: Math.round((state.emergencyFund / SETTINGS.essentialsPerMonth) * 10) / 10,
    sipStreak: state.sipStreak,
    debt: Math.round(state.debt),
    point: report.coachLine,
  };
}

/** Which library tags fit this month (RAG): the same order of urgency as the rule coach. */
export function coachTags(f: CoachFacts): string[] {
  if (f.strikes.includes("scam")) return ["scam"];
  if (f.strikes.includes("missed-emi") || f.borrowed > 0 || f.interest > 0 || f.debt > 0) return ["debt"];
  if (f.strikes.includes("burnout") || f.happiness < SETTINGS.lowHappiness) return ["happy", "budget"];
  if (f.sipStreak === 0) return ["sip"];
  if (f.emergencyMonths < 1) return ["emergency"];
  return ["budget", "sip"];
}

/** The reply format. tipId must be one of the tips the server sent. */
export const coachSchema = (tipIds: string[]) => ({
  type: "object",
  properties: { line: { type: "string" }, tipId: { type: "string", enum: tipIds } },
  required: ["line", "tipId"],
  additionalProperties: false,
});

/** Every number the coach is allowed to say: the facts' own numbers and the helpline. */
export function allowedNumbers(f: CoachFacts): Set<number> {
  const ok = new Set<number>([C.helpline, f.month, f.borrowed, f.overspent, f.interest, f.scoreBefore, f.scoreAfter, f.happiness, f.debt, f.sipStreak]);
  ok.add(Math.abs(f.scoreAfter - f.scoreBefore));
  ok.add(SETTINGS.debtInterestRate * 100);
  for (const c of f.choices) for (const n of numbersIn(c.text)) ok.add(n);
  for (const n of numbersIn(f.point)) ok.add(n); // e.g. "₹500 is enough to start"
  return ok;
}

/** Numbers written in a line: "₹12,000" → 12000, "₹12k" → 12000, "3%" → 3. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/gi)].map((m) => {
    const n = Number(m[1].replaceAll(",", ""));
    return m[2] ? n * 1_000 : n;
  });
}

/**
 * Checks the AI's line. Returns it (and its tip) or null.
 *  - one short line: maxWords or fewer, no line breaks;
 *  - no links, and never asks for an OTP, PIN or password;
 *  - every number in it must be one code gave it, so the coach can't invent a rate or amount;
 *  - the tip must be one of those the server retrieved.
 */
export function checkCoach(reply: unknown, f: CoachFacts, tipIds: string[]): { line: string; tipId: string } | null {
  const r = reply as { line?: unknown; tipId?: unknown };
  if (typeof r?.line !== "string" || typeof r.tipId !== "string") return null;
  const line = r.line.trim();
  if (!line || /\n/.test(line) || line.split(/\s+/).length > C.maxWords) return null;
  if (/https?:|www\./i.test(line) || /(share|tell|send|give)[^.]*\b(otp|pin|password)\b/i.test(line)) return null;
  const ok = allowedNumbers(f);
  if (numbersIn(line).some((n) => !ok.has(n))) return null;
  if (!tipIds.includes(r.tipId)) return null;
  return { line, tipId: r.tipId };
}
