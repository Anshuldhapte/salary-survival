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
    return "Strike. No bank asks for an OTP. Ever. If it happens for real, call 1930.";
  if (report.strikes.includes("burnout"))
    return "Strike. You burned out. Saying no to everything isn't a strategy either.";
  if (report.borrowed > 0)
    return `You put ${rupees(report.borrowed)} on credit. At ${SETTINGS.debtInterestRate * 100}% a month, it compounds against you.`;
  if (report.interest > 0)
    return `${rupees(report.interest)} gone to interest. You paid that for nothing. Clear the card first.`;
  if (state.happiness < SETTINGS.lowHappiness)
    return "You're running on empty. Budgeting for fun is still budgeting.";

  const parts = scoreParts(state);
  if (parts.investing === 0) return "No SIP this month. ₹500 is enough to start. Time does the heavy lifting.";
  if (parts.safety < 0.25) return "Emergency fund's thin. One surprise bill and you're borrowing.";
  if (report.scoreAfter > report.scoreBefore) return "Score up. Savings grew and you still had a life. That's the move.";
  return "Steady month. Keep building towards three months of costs in the bank.";
}
