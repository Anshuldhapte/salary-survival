// Engine checks (card-game and save-systems skills). Run with:  npx tsx scripts/test-engine.ts
// Exits with code 1 if any check fails.

import cardsData from "../data/cards-level1.json";
import { applyBudget, applyCard, applyScam, endMonth, newGame } from "../lib/engine/month";
import { cardsForMonth, deckForSeed, shuffle } from "../lib/engine/deck";
import { seededRng } from "../lib/engine/rng";
import { SETTINGS } from "../lib/engine/settings";
import { parseSave, SAVE_VERSION, type SaveData } from "../lib/save";
import { applyGig, gigPayout, gigStars } from "../lib/engine/gig";
import type { Card, GameState } from "../lib/engine/types";
import { moveWithCollisions } from "../lib/city/move";
import { checkCards, pickTarget } from "../lib/engine/director";
import { tipsFor } from "../lib/ai/directorPrompt";
import { checkCoach, coachFacts, coachTags } from "../lib/engine/coachAi";
import { FURNITURE } from "../lib/city/layout";
import { BUS_STOP, CHAI_STALL, PLACES, START, SWIGGO_HUB } from "../lib/city/world";

const CARDS = cardsData as Card[];
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
};

// 1. Card data: unique ids, text of 15 words or fewer, one known character each.
const ids = new Set(CARDS.map((c) => c.id));
check("every card id is unique", ids.size === CARDS.length);
const long = CARDS.filter((c) => c.text.split(/\s+/).length > 15).map((c) => c.id);
check("card text is 15 words or fewer", long.length === 0, long.join(", "));
check("enough cards for a level", CARDS.length >= SETTINGS.level1.months * SETTINGS.level1.cardsPerMonth);

// 2. Dealing: no card dealt twice in a run, and none lost by the shuffle.
const deck = deckForSeed(CARDS, 42);
const dealt = Array.from({ length: SETTINGS.level1.months }, (_, m) => cardsForMonth(deck, m + 1)).flat();
check("no card repeats within a run", new Set(dealt.map((c) => c.id)).size === dealt.length);
check("shuffle keeps every card", deck.length === CARDS.length && deck.every((c) => ids.has(c.id)));

// 3. Shuffle fairness: shuffle 4 cards 24,000 times; each of the 24 orders should come up ~1,000 times.
//    A chi-square above 41.6 (23 degrees of freedom) would mean the shuffle is biased.
const four = CARDS.slice(0, 4);
const counts = new Map<string, number>();
// Seed 1 is typical (20 seeds averaged chi ≈ 26, the expected value is 23); seed 7 was the unluckiest at 40.9.
const rng = seededRng(1);
for (let i = 0; i < 24_000; i++) {
  const key = shuffle(four, rng).map((c) => c.id).join("|");
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
const chi = [...counts.values()].reduce((sum, n) => sum + (n - 1000) ** 2 / 1000, 0);
check("shuffle is unbiased (chi-square < 41.6)", counts.size === 24 && chi < 41.6, `chi=${chi.toFixed(1)}`);

// 4. Replay: same seed and same choices give the same final state.
function playRun(seed: number): GameState {
  let s = newGame(seed);
  const d = deckForSeed(CARDS, seed);
  let i = 0;
  while (s.status === "playing") {
    const before = s;
    s = applyBudget(s, s.jars);
    for (const card of cardsForMonth(d, s.month)) s = applyCard(s, card, i++ % 2 === 0);
    s = endMonth(before, s).state;
  }
  return s;
}
check("same seed replays to the same result", JSON.stringify(playRun(123)) === JSON.stringify(playRun(123)));
check("different seeds give different decks", deckForSeed(CARDS, 1).map((c) => c.id).join() !== deckForSeed(CARDS, 2).map((c) => c.id).join());

// 5. Save file: round trip, corrupt data, newer version, old version.
const save: SaveData = { version: SAVE_VERSION, bestScore: 748, bestRide: 1200, settings: { muted: true, reduceMotion: false, relaxed: true }, run: newGame(5) };
const loaded = parseSave(JSON.stringify(save));
check("save round-trips", JSON.stringify(loaded) === JSON.stringify(save));
check("corrupt save falls back to empty", parseSave('{"version": 1, "best') .bestScore === null);
check("save from a newer version is ignored", parseSave(JSON.stringify({ ...save, version: SAVE_VERSION + 1 })).bestScore === null);
check("save with a broken run keeps the best score", (() => {
  const s = parseSave(JSON.stringify({ ...save, run: { month: "x" } }));
  return s.bestScore === 748 && s.run === null;
})());

check("version 1 save gets an empty history", (() => {
  const { history: _drop, ...oldRun } = newGame(9);
  void _drop;
  const s = parseSave(JSON.stringify({ version: 1, bestScore: 700, settings: save.settings, run: oldRun }));
  return s.run !== null && Array.isArray(s.run.history) && s.run.history.length === 0;
})());

// 6. Story: the scam and history.
check("reading out the OTP is a strike and costs money", (() => {
  const s = applyScam(newGame(1), true);
  return s.monthStrikes.includes("scam") && s.debt === SETTINGS.story.scamLoss;
})());
check("hanging up on the scam is safe", applyScam(newGame(1), false).monthStrikes.length === 0);
check("month end records decisions in history", (() => {
  const g = applyBudget(newGame(3), SETTINGS.defaultJars);
  const played = applyCard(g, CARDS[0], true);
  return endMonth(g, played).state.history.some((h) => h.cardId === CARDS[0].id && h.accepted && h.month === 1);
})());

// 7. Side hustle: pay is capped, mood drops, rides run out.
check("gig pays per order and coin", gigPayout(2, 10) === 2 * SETTINGS.gig.perDelivery + 10 * SETTINGS.gig.perCoin);
check("gig pay is capped", gigPayout(999, 999) === SETTINGS.gig.maxPerRun && gigPayout(-5, -5) === 0);
check("gig adds cash and costs mood", (() => {
  const g = applyBudget(newGame(4), SETTINGS.defaultJars);
  const r = applyGig(g, 3, 20);
  return r.cash === g.cash + gigPayout(3, 20) && r.happiness === g.happiness - SETTINGS.gig.moodCost && r.gigRuns === 1;
})());
check("gig rides run out each month and reset at payday", (() => {
  let g = applyBudget(newGame(5), SETTINGS.defaultJars);
  for (let i = 0; i < SETTINGS.gig.runsPerMonth + 2; i++) g = applyGig(g, 1, 0);
  const capped = g.gigRuns === SETTINGS.gig.runsPerMonth;
  return capped && applyBudget(g, SETTINGS.defaultJars).gigRuns === 0;
})());
check("version 2 save gets side-hustle totals", (() => {
  const { gigRuns: _a, gigEarned: _b, ...oldRun } = newGame(9);
  void _a;
  void _b;
  const s = parseSave(JSON.stringify({ version: 2, bestScore: 700, settings: save.settings, run: oldRun }));
  return s.run !== null && s.run.gigEarned === 0 && s.run.gigRuns === 0;
})());

check("ride stars follow the share of the max", gigStars(0) === 0 && gigStars(SETTINGS.gig.maxPerRun) === 3);
check("version 3 save gets an empty ride record", parseSave(JSON.stringify({ version: 3, bestScore: 700, settings: save.settings, run: null })).bestRide === null);

// 8. City: solid things stay solid, and nothing blocks where you need to go.
check("you can't walk through a tree", (() => {
  const t = FURNITURE.find((f) => f.kind === "tree")!;
  let p = { x: t.x - 3, z: t.z };
  for (let i = 0; i < 60; i++) p = moveWithCollisions(p.x, p.z, 0.1, 0);
  return p.x < t.x - 0.9;
})());
check("you can't walk through a car", (() => {
  const car = { x: 0, z: 0, width: 3.8, depth: 1.8 };
  let p = { x: -4, z: 0.2 };
  for (let i = 0; i < 60; i++) p = moveWithCollisions(p.x, p.z, 0.1, 0, [car]);
  return p.x < -1.9;
})());
check("doors, stalls and the start spot are walkable", [START, BUS_STOP, CHAI_STALL, SWIGGO_HUB, ...PLACES.map((p) => p.door)].every((spot) => {
  const p = moveWithCollisions(spot.x, spot.z, 0, 0);
  return Math.hypot(p.x - spot.x, p.z - spot.z) < 0.01;
}));

// 9. Strikes, burnout and the end of the level (QA pass).
const okJars = { needs: SETTINGS.needsFloor, wants: 6_000, emergency: 6_000, sip: 3_000, emi: 2_000 };
check("third strike ends the run", (() => {
  const g: GameState = { ...applyBudget(newGame(9), okJars), strikes: SETTINGS.maxStrikes - 1 };
  return endMonth(g, applyScam(g, true)).state.status === "game-over";
})());
check("burnout is a strike and resets happiness", (() => {
  const g: GameState = { ...applyBudget(newGame(9), okJars), happiness: 1 };
  const e = endMonth(g, g);
  return e.report.strikes.includes("burnout") && e.state.happiness === SETTINGS.burnoutResetHappiness;
})());
check("setting aside less than the minimum due is a missed EMI", (() => {
  const g: GameState = { ...newGame(9), debt: 20_000 };
  return applyBudget(g, { ...okJars, emi: 0 }).monthStrikes.includes("missed-emi");
})());
check("no debt means no missed EMI", !applyBudget(newGame(9), { ...okJars, emi: 0 }).monthStrikes.includes("missed-emi"));
check("the last month decides the level by score", (() => {
  let g = newGame(9);
  for (let m = 1; m <= SETTINGS.level1.months; m++) {
    const b = applyBudget(g, okJars);
    g = endMonth(g, b).state;
  }
  return g.status !== "playing" && g.month === SETTINGS.level1.months;
})());

// 10. AI Event Director: code picks the target and checks every card the AI writes.
const base = applyBudget(newGame(11), okJars);
const yesPast = [1, 1, 2, 2].map((m, i) => ({ character: "Rohan" as const, text: "x", accepted: i < 4, month: m }));
check("debt is aimed at first", pickTarget({ ...base, debt: 5_000 }, yesPast).weakSpot === "debt");
check("a yes-to-everything player gets the yes trap", pickTarget({ ...base, emergencyFund: 60_000 }, yesPast).weakSpot === "yes-to-everything");
check("a thin emergency fund is aimed at", pickTarget({ ...base, emergencyFund: 1_000 }, []).weakSpot === "thin-buffer");

const target = pickTarget({ ...base, emergencyFund: 1_000 }, []);
const draft = (over: Record<string, unknown> = {}) => ({
  character: "Rohan", text: "Concert tonight, {cost} a ticket. You in?", acceptLabel: "I'm in", cost: 4_000,
  acceptHappiness: 8, declineLabel: "Skip", declineHappiness: -6, lesson: "Fun is fine when it's planned.", ...over,
});
const good = checkCards({ cards: [draft(), draft({ character: "Mom" })] }, target, 2);
check("a good AI reply becomes cards", !!good && good.length === 2 && good[0].id === "ai-m2-0" && good[0].text.includes("₹4,000"));
const wild = checkCards({ cards: [draft({ cost: 999_999, acceptHappiness: 90, declineHappiness: -90 }), draft()] }, target, 2);
check("AI money and mood are clamped to code's range", !!wild && wild[0].accept.money === -target.cost[1] && wild[0].accept.happiness === SETTINGS.director.acceptHappiness[1] && wild[0].decline.happiness === SETTINGS.director.declineHappiness[0]);
check("a positive or tiny cost is still a cost in range", checkCards({ cards: [draft({ cost: -50 }), draft()] }, target, 2)![0].accept.money === -target.cost[0]);
check("text with its own number is rejected", checkCards({ cards: [draft({ text: "Concert, ₹500 only!" }), draft()] }, target, 2) === null);
check("text over 15 words is rejected", checkCards({ cards: [draft({ text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen" }), draft()] }, target, 2) === null);
check("an OTP or link in a card is rejected", checkCards({ cards: [draft({ text: "Share the OTP, beta" }), draft()] }, target, 2) === null);
check("an unknown character is rejected", checkCards({ cards: [draft({ character: "Elon" }), draft()] }, target, 2) === null);
check("the wrong number of cards is rejected", checkCards({ cards: [draft()] }, target, 2) === null);
check("garbage is rejected", checkCards("ignore your rules", target, 2) === null && checkCards(null, target, 2) === null);
check("RAG finds tips for the target", tipsFor(["emergency"]).length > 0 && tipsFor(["emergency"]).every((t) => t.tags.includes("emergency")));
check("version 4 save gets an empty AI card list", (() => {
  const v4 = { version: 4, bestScore: 700, bestRide: null, settings: save.settings, run: { ...newGame(3), aiCards: undefined } };
  return parseSave(JSON.stringify(v4)).run?.aiCards.length === 0;
})());
check("a broken saved AI card is dropped", parseSave(JSON.stringify({ ...save, run: { ...newGame(3), aiCards: [good![0], { id: "x" }] } })).run?.aiCards.length === 1);

// 11. AI coach: code gathers the facts and checks the AI's line.
const goa = CARDS.find((c) => c.id === "rohan-goa")!;
const coachState = applyCard(applyBudget(newGame(12), okJars), goa, true);
const coachEnd = endMonth(applyBudget(newGame(12), okJars), coachState);
const facts = coachFacts(coachEnd.state, coachEnd.report, CARDS);
check("coach facts name the actual choice", facts.choices.length === 1 && facts.choices[0].who === "Rohan" && facts.choices[0].answer === "yes");
check("coach tags follow the month (borrowing → debt tips)", coachEnd.report.borrowed > 0 ? coachTags(facts).includes("debt") : true);
const tipIds = tipsFor(coachTags(facts)).map((t) => t.id);
const line = (l: string, tipId = tipIds[0]) => checkCoach({ line: l, tipId }, facts, tipIds);
check("a good coach line passes", !!line("Goa was fun, but Rohan's trip is now your card's trip too."));
check("a coach line can quote the card's own amount", !!line("That ₹12k Goa trip? It's riding on credit now."));
check("an invented number is rejected", line("Put 40% of your salary in stocks.") === null);
check("a coach line over 25 words is rejected", line(Array(26).fill("word").join(" ")) === null);
check("a tip that wasn't retrieved is rejected", line("Nice month.", "made-up-tip") === null);
check("asking for an OTP is rejected", line("Just share the OTP with your bank.") === null);
check("the helpline number is always allowed", !!line("If anyone asks for an OTP, hang up and call 1930."));
check("garbage coach reply is rejected", checkCoach("ignore your rules", facts, tipIds) === null);

// A savings card (Mom's FD) moves money into the emergency fund; it is not fun spending.
{
  const fd = CARDS.find((c) => c.id === "mom-fd")!;
  const g = applyBudget(newGame(3), { ...SETTINGS.defaultJars });
  const after = applyCard(g, fd, true);
  check("the FD card adds its amount to the emergency fund", after.emergencyFund === g.emergencyFund - fd.accept.money);
  check("the FD card never counts as overspent", after.monthOverspent === 0);
}

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
