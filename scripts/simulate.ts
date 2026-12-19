// Bot simulation: plays Level 1 many times with three play styles, to tune settings.ts.
// Run with:  npx tsx scripts/simulate.ts
// Target (from the MVP doc): balanced wins 60%+, always-spend loses 90%+, always-save loses 70%+.

import cardsData from "../data/cards-level1.json";
import { SETTINGS } from "../lib/engine/settings";
import { applyBudget, applyCard, endMonth, minimumDue, newGame } from "../lib/engine/month";
import { cardsForMonth, deckForSeed } from "../lib/engine/deck";
import { moneyHealthScore } from "../lib/engine/score";
import type { Card, GameState, Jars } from "../lib/engine/types";

const CARDS = cardsData as Card[];
const RUNS = 200;
const salary = SETTINGS.level1.salary;

type Bot = {
  budget: (s: GameState) => Jars;
  accepts: (s: GameState, card: Card) => boolean;
};

/** Puts whatever is left of the salary into one jar. */
const fill = (jars: Omit<Jars, "wants">, into: "wants"): Jars => {
  const used = jars.needs + jars.emergency + jars.sip + jars.emi;
  return { ...jars, [into]: Math.max(0, salary - used) } as Jars;
};

const BOTS: Record<string, Bot> = {
  // Lives for today: no saving, says yes to everything, pays only the minimum due.
  spend: {
    budget: (s) => fill({ needs: SETTINGS.needsFloor, emergency: 0, sip: 0, emi: minimumDue(s) }, "wants"),
    accepts: () => true,
  },
  // Saves everything possible and says no to everything.
  save: {
    budget: (s) => ({ needs: SETTINGS.needsFloor, wants: 0, emergency: salary - SETTINGS.needsFloor - 3000 - minimumDue(s), sip: 3000, emi: minimumDue(s) }),
    accepts: (_s, card) => card.accept.money >= 0,
  },
  // The default split; says yes when it fits the Wants money left or matters to family/home.
  balanced: {
    budget: (s) => {
      const d = SETTINGS.defaultJars;
      const emi = Math.max(d.emi, minimumDue(s));
      return { ...d, emi, wants: d.wants - (emi - d.emi) };
    },
    accepts: (s, card) =>
      card.accept.money >= 0 || -card.accept.money <= s.wantsLeft || card.character === "Mom" || card.character === "Venkatesh uncle",
  },
  // Taps "Looks good" on the default budget every month, then says yes to every card.
  yesToAll: {
    budget: (s) => BOTS.balanced.budget(s),
    accepts: () => true,
  },
};

for (const [name, bot] of Object.entries(BOTS)) {
  const results: Record<string, number> = {};
  let scoreTotal = 0;
  for (let run = 0; run < RUNS; run++) {
    let s = newGame(run + 1); // seeds 1..200: the same 200 runs every time
    const deck = deckForSeed(CARDS, s.seed);
    while (s.status === "playing") {
      const before = s;
      s = applyBudget(s, bot.budget(s));
      for (const card of cardsForMonth(deck, s.month)) s = applyCard(s, card, bot.accepts(s, card));
      s = endMonth(before, s).state;
    }
    const outcome = s.status === "level-complete" ? "win" : s.strikes >= SETTINGS.maxStrikes ? "lose:strikes" : "lose:score";
    results[outcome] = (results[outcome] ?? 0) + 1;
    scoreTotal += moneyHealthScore(s);
  }
  const winPct = Math.round(((results.win ?? 0) / RUNS) * 100);
  console.log(`${name.padEnd(9)} win ${String(winPct).padStart(3)}%  avg score ${Math.round(scoreTotal / RUNS)}  ${JSON.stringify(results)}`);
}
