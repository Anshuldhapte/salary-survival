// Money Health Score: a credit-score-style number from 300 to 900.
// It is built from four parts, each scored 0 to 1, then weighted.

import { SETTINGS } from "./settings";
import type { GameState } from "./types";

/** Keeps a number between 0 and 1. */
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** The four parts of the score, each 0 (bad) to 1 (perfect). */
export function scoreParts(state: GameState) {
  const target = SETTINGS.essentialsPerMonth * SETTINGS.emergencyMonthsTarget;
  const worstDebt = SETTINGS.level1.salary * SETTINGS.debtWorstMonthsOfSalary;
  return {
    // Safety: how close the emergency fund is to 3 months of essentials.
    safety: clamp01(state.emergencyFund / target),
    // Debt: 1 with no debt, 0 when debt reaches one month of salary.
    debt: clamp01(1 - state.debt / worstDebt),
    // Happiness: the meter itself.
    happiness: clamp01(state.happiness / 100),
    // Investing: share of months so far with the SIP paid in a row.
    investing: clamp01(state.sipStreak / SETTINGS.level1.months),
  };
}

/** The score itself: 300 plus up to 600 points from the weighted parts. */
export function moneyHealthScore(state: GameState): number {
  const parts = scoreParts(state);
  const w = SETTINGS.scoreWeights;
  const weighted =
    parts.safety * w.safety +
    parts.debt * w.debt +
    parts.happiness * w.happiness +
    parts.investing * w.investing;
  const range = SETTINGS.scoreMax - SETTINGS.scoreMin;
  return Math.round(SETTINGS.scoreMin + weighted * range);
}

/** Stars at level end: 0 to 3, from the thresholds in settings. */
export function starsFor(score: number): number {
  return SETTINGS.starScores.filter((s) => score >= s).length;
}
