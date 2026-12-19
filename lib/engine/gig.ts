// Side hustle: the Delivery rush mini-game. The game screen only counts what the
// player did (orders delivered, coins grabbed); the money is decided here, by code,
// and capped, so a great run helps but can't buy your way out of bad budgeting.
// Riding also costs mood: hustling on top of a job is tiring (and can lead to burnout).

import { SETTINGS } from "./settings";
import type { GameState } from "./types";

const G = SETTINGS.gig;

/** Rides left this month. */
export const gigRunsLeft = (state: GameState) => Math.max(0, G.runsPerMonth - state.gigRuns);

/** What a run pays: per order plus per coin, never below 0 or above the cap. */
export function gigPayout(deliveries: number, coins: number): number {
  const raw = Math.max(0, Math.floor(deliveries)) * G.perDelivery + Math.max(0, Math.floor(coins)) * G.perCoin;
  return Math.min(G.maxPerRun, raw);
}

/** Stars for a ride (0–3), by the share of the per-ride max it earned. */
export const gigStars = (earned: number) => G.starShares.filter((share) => earned >= share * G.maxPerRun).length;

/** Adds a finished run's pay to cash and takes its mood cost. No rides left = no change. */
export function applyGig(state: GameState, deliveries: number, coins: number): GameState {
  if (gigRunsLeft(state) === 0 || state.status !== "playing") return state;
  const earned = gigPayout(deliveries, coins);
  return {
    ...state,
    cash: state.cash + earned,
    happiness: Math.max(0, state.happiness - G.moodCost),
    gigRuns: state.gigRuns + 1,
    gigEarned: state.gigEarned + earned,
  };
}
