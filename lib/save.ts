// The save file (save-systems skill): ONE versioned JSON record in localStorage.
// It holds plain data only (numbers, flags, the run's seed), never React objects.
//
// Rules:
//  - Every save carries a "version". A save from a NEWER version is ignored, not half-loaded.
//  - Older saves are upgraded step by step (MIGRATIONS). Never delete a migration.
//  - Anything broken or missing falls back to safe defaults, so a bad save can't crash the game.
//  - The run is autosaved only at a safe point: the start of each month (payday).

import { useSyncExternalStore } from "react";
import type { GameState } from "./engine/types";
import { isCard } from "./engine/director";

export const SAVE_VERSION = 6; // 2: run history. 3: side-hustle totals. 4: best ride. 5: AI Director cards. 6: overspend count, Relaxed mode
const KEY = "salary-survival:save";
const OLD_BEST_KEY = "salary-survival:best-score:level1"; // before saves had versions

// relaxed: no card timer (tester feedback: money choices deserve thinking time). Old saves read it as off.
export type Settings = { muted: boolean; reduceMotion: boolean; relaxed: boolean };

export type SaveData = {
  version: number;
  bestScore: number | null;
  bestRide: number | null; // most ever earned in one Delivery rush ride
  settings: Settings;
  run: GameState | null; // a run in progress, saved at payday; null when none
};

const DEFAULTS: SaveData = { version: SAVE_VERSION, bestScore: null, bestRide: null, settings: { muted: false, reduceMotion: false, relaxed: false }, run: null };

// ---------- Pure functions (no browser), so scripts/test-engine.ts can test them ----------

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A run is only restored if every field the engine needs is there and sensible. */
function validRun(r: unknown): GameState | null {
  if (!r || typeof r !== "object") return null;
  const g = r as GameState;
  const nums = [g.seed, g.month, g.cash, g.emergencyFund, g.investments, g.sipStreak, g.debt, g.happiness, g.strikes];
  const jars = g.jars && [g.jars.needs, g.jars.wants, g.jars.emergency, g.jars.sip, g.jars.emi];
  if (!nums.every(isNum) || !jars || !jars.every(isNum) || g.status !== "playing") return null;
  const history = Array.isArray(g.history)
    ? g.history.filter((h) => h && typeof h.cardId === "string" && typeof h.accepted === "boolean" && isNum(h.month))
    : [];
  const gigEarned = isNum(g.gigEarned) ? g.gigEarned : 0;
  const aiCards = Array.isArray(g.aiCards) ? g.aiCards.filter(isCard) : []; // a broken card is dropped, not trusted
  return { ...g, history, gigEarned, aiCards, gigRuns: 0, wantsLeft: 0, monthStrikes: [], monthChoices: [], monthBorrowed: 0, monthOverspent: 0 };
}

/** Upgrades an old save one version at a time. Key = the version being upgraded FROM. */
const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 0 = no save record yet, only the old best-score key (handled in readSave).
  0: (d) => ({ ...d, settings: DEFAULTS.settings, run: null }),
  // Version 1 runs had no history: start it empty (characters simply remember from now on).
  1: (d) => ({ ...d, run: d.run && typeof d.run === "object" ? { ...(d.run as object), history: [] } : null }),
  // Version 2 runs had no side hustle yet: nothing earned so far.
  2: (d) => ({ ...d, run: d.run && typeof d.run === "object" ? { ...(d.run as object), gigRuns: 0, gigEarned: 0 } : null }),
  // Version 3 had no ride record yet.
  3: (d) => ({ ...d, bestRide: null }),
  // Version 4 runs had no AI cards: the Director starts writing from the next month.
  4: (d) => ({ ...d, run: d.run && typeof d.run === "object" ? { ...(d.run as object), aiCards: [] } : null }),
  // Version 5 runs had no overspend count or Relaxed mode: both start at zero / off.
  5: (d) => ({ ...d, run: d.run && typeof d.run === "object" ? { ...(d.run as object), monthOverspent: 0 } : null }),
};

/** Turns saved text into SaveData, never throwing. */
export function parseSave(text: string | null): SaveData {
  if (!text) return DEFAULTS;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    return DEFAULTS; // corrupt (e.g. a half-written save): start clean
  }
  if (!data || typeof data !== "object") return DEFAULTS;
  let v = isNum(data.version) ? data.version : 0;
  if (v > SAVE_VERSION) return DEFAULTS; // made by a newer version of the game: don't guess
  while (v < SAVE_VERSION) {
    data = MIGRATIONS[v](data);
    v += 1;
  }
  const s = (data.settings ?? {}) as Partial<Settings>;
  return {
    version: SAVE_VERSION,
    bestScore: isNum(data.bestScore) ? data.bestScore : null,
    bestRide: isNum(data.bestRide) ? data.bestRide : null,
    settings: { muted: s.muted === true, reduceMotion: s.reduceMotion === true, relaxed: s.relaxed === true },
    run: validRun(data.run),
  };
}

// ---------- Browser side ----------

let cache: SaveData | null = null; // read localStorage once, then keep it in memory
const listeners = new Set<() => void>();

function readSave(): SaveData {
  if (cache) return cache;
  const raw = window.localStorage.getItem(KEY);
  if (raw) cache = parseSave(raw);
  else {
    // Upgrade from the very first build, which stored only the best score.
    const oldBest = Number(window.localStorage.getItem(OLD_BEST_KEY));
    cache = parseSave(JSON.stringify({ version: 0, bestScore: oldBest || null }));
  }
  return cache;
}

function writeSave(next: SaveData) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next)); // one setItem = all or nothing
  } catch {
    // Storage full or blocked (private mode): the game still works, it just won't remember.
  }
  listeners.forEach((tell) => tell());
}

/** React hook: the current save, kept up to date. Defaults on the server. */
export function useSave(): SaveData {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    readSave,
    () => DEFAULTS,
  );
}

/** Saves the score if it beats the best. Returns the old best and whether this is a new best. */
export function recordScore(score: number): { previousBest: number | null; isNewBest: boolean } {
  const save = readSave();
  const isNewBest = save.bestScore === null || score > save.bestScore;
  writeSave({ ...save, bestScore: isNewBest ? score : save.bestScore, run: null });
  return { previousBest: save.bestScore, isNewBest };
}

/** Saves a Delivery rush ride's pay if it's a personal best. Returns the old best. */
export function recordRide(earned: number): { previousBest: number | null; isNewBest: boolean } {
  const save = readSave();
  const isNewBest = save.bestRide === null || earned > save.bestRide;
  if (isNewBest) writeSave({ ...save, bestRide: earned });
  return { previousBest: save.bestRide, isNewBest };
}

/** Autosave the run at payday (or clear it with null when the run ends). */
export const saveRun = (run: GameState | null) => writeSave({ ...readSave(), run });

export const saveSettings = (settings: Settings) => writeSave({ ...readSave(), settings });
