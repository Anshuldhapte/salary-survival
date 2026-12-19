// The year's goal, as plain rules. Code decides whether Mom comes for Diwali;
// the chats and the ending only show what this decides.

import { SETTINGS } from "./settings";
import type { GameState } from "./types";

/** Money counted towards the goal: cash in hand plus the emergency fund. */
export const goalSaved = (s: GameState) => Math.max(0, s.cash + s.emergencyFund);

/** 0..1, for the progress bar. */
export const goalProgress = (s: GameState) => Math.min(1, goalSaved(s) / SETTINGS.story.goalAmount);

/** Did you save enough for Mom's Diwali trip? */
export const goalMet = (s: GameState) => goalSaved(s) >= SETTINGS.story.goalAmount;

/** Is the player on track? Compares savings with an even share of the goal per month. */
export const goalOnTrack = (s: GameState) =>
  goalSaved(s) >= (SETTINGS.story.goalAmount * Math.min(s.month, SETTINGS.level1.months)) / SETTINGS.level1.months - 1;
