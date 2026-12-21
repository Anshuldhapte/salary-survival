// The monthly loop: start the game, set the budget, play cards, end the month.
// Every function takes a state and returns a NEW state (it never edits the old one),
// which makes the rules easy to test and easy for React to redraw.

import { SETTINGS } from "./settings";
import { coachLine } from "./coach";
import { moneyHealthScore } from "./score";
import { goalMet } from "./story";
import type { Card, GameState, Jars, MonthReport, StrikeReason } from "./types";

/** A fresh run at month 1 of Level 1. The seed decides the deck order. */
export function newGame(seed: number): GameState {
  return {
    seed,
    month: 1,
    jars: { ...SETTINGS.defaultJars },
    wantsLeft: 0,
    cash: SETTINGS.startCash,
    emergencyFund: SETTINGS.startEmergency,
    investments: 0,
    sipStreak: 0,
    debt: SETTINGS.startDebt,
    happiness: SETTINGS.startHappiness,
    strikes: 0,
    monthStrikes: [],
    monthChoices: [],
    monthBorrowed: 0,
    monthOverspent: 0,
    gigRuns: 0,
    gigEarned: 0,
    aiCards: [],
    history: [],
    status: "playing",
  };
}

/** Total rupees placed in the jars. */
export const jarTotal = (j: Jars) => j.needs + j.wants + j.emergency + j.sip + j.emi;

/** The least the EMI jar must hold this month to avoid a strike (0 if no debt). */
export function minimumDue(state: GameState): number {
  if (state.debt <= 0) return 0;
  const due = Math.max(SETTINGS.minDueFloor, state.debt * SETTINGS.minDueShare);
  // Round up to a slider step, and never more than the whole debt.
  const stepped = Math.ceil(due / SETTINGS.sliderStep) * SETTINGS.sliderStep;
  return Math.min(stepped, Math.ceil(state.debt));
}

/** Is this budget allowed? Returns a reason if not, or null if it is fine. */
export function budgetProblem(jars: Jars): string | null {
  if (jars.needs < SETTINGS.needsFloor) return "Needs must cover rent, food and bills.";
  if (jarTotal(jars) > SETTINGS.level1.salary) return "You've planned more than your salary.";
  return null;
}

/**
 * Payday + budget: the salary is split into the jars.
 * Any unallocated salary goes to cash in hand.
 */
export function applyBudget(state: GameState, jars: Jars): GameState {
  const s = { ...state, jars: { ...jars }, monthStrikes: [] as StrikeReason[], monthChoices: [], monthBorrowed: 0, monthOverspent: 0, gigRuns: 0 };
  const unallocated = SETTINGS.level1.salary - jarTotal(jars);

  // Missed EMI: you owed money and set aside less than the minimum due.
  if (jars.emi < minimumDue(state)) s.monthStrikes.push("missed-emi");

  // Needs pays rent and essentials; anything above that is kept as cash.
  s.cash += unallocated + (jars.needs - SETTINGS.essentialsPerMonth);
  s.emergencyFund += jars.emergency;
  s.investments += jars.sip;
  s.sipStreak = jars.sip > 0 ? s.sipStreak + 1 : 0;

  // EMI pays debt down; what is not needed goes back to cash.
  const repaid = Math.min(s.debt, jars.emi);
  s.debt -= repaid;
  s.cash += jars.emi - repaid;

  // Wants is this month's fun money, and having some makes you happier.
  s.wantsLeft = jars.wants;
  const boost = (jars.wants / 1000) * SETTINGS.happinessPer1000Wants;
  s.happiness = clampHappiness(s.happiness + Math.min(SETTINGS.wantsHappinessCap, boost));
  return s;
}

/** Plays one card. accepted = swiped right. timedOut counts as a decline. */
export function applyCard(state: GameState, card: Card, accepted: boolean, timedOut = false): GameState {
  const effect = accepted ? card.accept : card.decline;
  let s = { ...state, monthChoices: [...state.monthChoices, { cardId: card.id, accepted, timedOut }] };
  s.happiness = clampHappiness(s.happiness + effect.happiness);
  if (effect.money >= 0) s = { ...s, cash: s.cash + effect.money };
  else if (effect.saves) s = save(s, -effect.money);
  else s = spendFun(s, -effect.money);
  return s;
}

/**
 * Spending on fun: comes out of the Wants jar first. Anything past it is "overspent"
 * (it came out of cash or savings), so the coach can call it out instead of praising the month.
 */
function spendFun(state: GameState, amount: number): GameState {
  const over = Math.max(0, amount - state.wantsLeft);
  return { ...spend(state, amount), monthOverspent: state.monthOverspent + over };
}

/**
 * Moving money into savings (e.g. Mom's FD): it leaves Wants or cash and lands in the
 * emergency fund. Not spending, so it never counts as overspent; if there isn't enough
 * money in hand, the rest is borrowed like any other payment.
 */
function save(state: GameState, amount: number): GameState {
  const paid = spend(state, amount);
  return { ...paid, emergencyFund: paid.emergencyFund + amount };
}

/** The ShopKart sale: one impulse buy, a small mood lift, paid like any fun spend. */
export function applyShop(state: GameState): GameState {
  const st = SETTINGS.story;
  const s = { ...state, monthChoices: [...state.monthChoices, { cardId: st.shopId, accepted: true, timedOut: false }] };
  return { ...spendFun(s, st.shopCost), happiness: clampHappiness(s.happiness + st.shopHappiness) };
}

/**
 * The stranger at the bus stop. saidOtp = the player read out the OTP:
 * the fraudster empties part of the account and it counts as a strike.
 * Hanging up (or letting the timer run out) is always safe.
 */
export function applyScam(state: GameState, saidOtp: boolean): GameState {
  const choice = { cardId: SETTINGS.story.scamId, accepted: saidOtp, timedOut: false };
  const s = { ...state, monthChoices: [...state.monthChoices, choice] };
  if (!saidOtp) return s;
  return { ...spend(s, SETTINGS.story.scamLoss), monthStrikes: [...s.monthStrikes, "scam" as const] };
}

/**
 * Pays a cost in this order: Wants jar, cash, emergency fund, and finally
 * borrowing (debt). Borrowing is what an overspender ends up doing.
 */
export function spend(state: GameState, amount: number): GameState {
  const s = { ...state };
  let left = amount;
  const take = (have: number) => {
    const used = Math.min(have, left);
    left -= used;
    return have - used;
  };
  s.wantsLeft = take(s.wantsLeft);
  s.cash = take(s.cash);
  s.emergencyFund = take(s.emergencyFund);
  s.debt += left;
  s.monthBorrowed += left;
  return s;
}

/**
 * Month end: unspent Wants is spent on everyday treats, interest is added, happiness drains,
 * burnout and strikes are checked, and the game moves to the next month.
 */
export function endMonth(before: GameState, state: GameState): { state: GameState; report: MonthReport; judged: GameState } {
  const scoreBefore = moneyHealthScore(before);
  const s = { ...state, monthStrikes: [...state.monthStrikes] };

  s.wantsLeft = 0; // the rest of the fun money goes on everyday treats

  const interest = Math.round(s.debt * SETTINGS.debtInterestRate);
  s.debt += interest;

  s.happiness = clampHappiness(s.happiness - SETTINGS.monthlyHappinessDrain);
  if (s.happiness <= 0) {
    // Burnout: a strike, plus a forced recovery spend (a trip home, a weekend off).
    s.monthStrikes.push("burnout");
    Object.assign(s, spend(s, SETTINGS.burnoutRecoveryCost));
    s.happiness = SETTINGS.burnoutResetHappiness;
  }

  // Remember this month's decisions for the story (callbacks, chats, what you wear).
  s.history = [...s.history, ...s.monthChoices.map((c) => ({ cardId: c.cardId, accepted: c.accepted, month: s.month }))];

  s.strikes += s.monthStrikes.length;
  if (s.strikes >= SETTINGS.maxStrikes) s.status = "game-over";
  else if (s.month >= SETTINGS.level1.months)
    s.status = moneyHealthScore(s) >= SETTINGS.passScore ? "level-complete" : "game-over";
  const scoreAfter = moneyHealthScore(s); // the level's result is judged here, before Diwali

  // The month's report (and the coach's line) describe the month itself, before Diwali.
  const report: MonthReport = {
    month: s.month,
    choices: s.monthChoices,
    borrowed: s.monthBorrowed,
    overspent: s.monthOverspent,
    tripCost: 0,
    interest,
    strikes: s.monthStrikes,
    scoreBefore,
    scoreAfter,
    coachLine: "",
  };
  report.coachLine = coachLine(s, report);
  const judged = { ...s }; // the month as judged, before Diwali: what the coach talks about

  // After a won level comes Diwali: if you saved enough, Mom visits and you pay for her
  // trip. It happens after the level is judged, so saving for it never costs you the win.
  // The goal counts cash + emergency fund, and the trip costs less than the goal, so
  // paying for it never pushes you into debt.
  if (s.status === "level-complete" && goalMet(s)) {
    report.tripCost = SETTINGS.story.tripCost;
    Object.assign(s, spend(s, report.tripCost));
    s.history = [...s.history, { cardId: SETTINGS.story.tripId, accepted: true, month: s.month }];
  }

  if (s.status === "playing") s.month += 1;
  return { state: s, report, judged };
}

const clampHappiness = (h: number) => Math.min(100, Math.max(0, Math.round(h)));
