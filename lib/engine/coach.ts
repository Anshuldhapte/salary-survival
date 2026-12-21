// The month-end coach line. For now it is plain rules, checked in order:
// the first rule that matches this month wins. This line shows at once and is the fallback;
// the AI coach (coachAi.ts, app/api/coach) rewrites it about the player's own choices.

import { SETTINGS } from "./settings";
import { scoreParts } from "./score";
import type { GameState, MonthReport } from "./types";

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function coachLine(state: GameState, report: MonthReport): string {
  if (report.strikes.includes("missed-emi"))
    return "Strike. You skipped the minimum due. Your credit score just took that personally.";
  if (report.strikes.includes("scam"))
    return `Strike. No bank asks for an OTP. Ever. If it happens for real, call ${SETTINGS.coach.helpline}.`;
  if (report.strikes.includes("burnout"))
    return "Strike. You burned out. Saying no to everything isn't a strategy either.";
  if (report.borrowed > 0)
    return `You put ${rupees(report.borrowed)} on credit. At ${SETTINGS.debtInterestRate * 100}% a month, it compounds against you.`;
  if (report.overspent > 0)
    return `You spent ${rupees(report.overspent)} past your fun money. It came out of your cash, which should have been savings.`;
  if (report.interest > 0)
    return `${rupees(report.interest)} gone to interest. You paid that for nothing. Clear the card first.`;
  if (state.happiness < SETTINGS.lowHappiness)
    return "You're running on empty. Budgeting for fun is still budgeting.";

  const parts = scoreParts(state);
  if (parts.investing === 0) return `No SIP this month. ₹${SETTINGS.sliderStep} is enough to start. Time does the heavy lifting.`;
  if (parts.safety < 0.25) return "Emergency fund's thin. One surprise bill and you're borrowing.";
  // Good months get a different line each time, so the coach doesn't sound like a recording.
  const pick = (lines: string[]) => lines[(report.month - 1) % lines.length];
  if (report.scoreAfter > report.scoreBefore)
    return pick([
      "Score up. Savings grew and you still had a life. That's the move.",
      "Another month inside the budget. Boring is how savings get built.",
      "You spent on purpose, not on impulse. Your future self noticed.",
      "Up again. Three months of costs in the bank is the finish line.",
    ]);
  return pick([
    "Steady month. Keep building towards three months of costs in the bank.",
    "Nothing broke, nothing grew much. Try nudging the SIP up next month.",
    "Flat month. Small changes to the jars add up over a year.",
  ]);
}
