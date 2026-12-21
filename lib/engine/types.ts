// The shapes of the data the game passes around. No logic here.

/** The five budget jars, in rupees. */
export type Jars = {
  needs: number; // rent, food, bills
  wants: number; // fun money this month: plans, food delivery, shopping
  emergency: number; // added to the emergency fund
  sip: number; // added to investments (a monthly SIP)
  emi: number; // pays back debt
};

/** What one side of a card does when chosen. money < 0 is a cost, > 0 is income. */
export type CardEffect = {
  label: string; // button text, e.g. "Book it"
  money: number;
  happiness: number;
  saves?: boolean; // true: the money goes into the emergency fund (e.g. opening an FD), it isn't spent
};

/** A swipe card. Swipe right = accept, swipe left or time out = decline. */
export type Card = {
  id: string;
  character: "Rohan" | "Mom" | "Venkatesh uncle" | "Priya from HR";
  text: string; // 15 words or fewer
  accept: CardEffect;
  decline: CardEffect;
  lesson: string; // one line the coach can use if this card mattered
  wear?: "sneakers" | "shades"; // accepting it gives your character this to wear in the city
};

/** Why a strike was given. */
export type StrikeReason = "missed-emi" | "burnout" | "scam";

/** What happened in one month, for the Month end screen. */
export type MonthReport = {
  month: number;
  choices: { cardId: string; accepted: boolean; timedOut: boolean }[];
  borrowed: number; // money you had to borrow this month
  overspent: number; // spent past the Wants jar, out of cash or savings
  tripCost: number; // Mom's Diwali trip, paid in the last month if the goal was met (else 0)
  interest: number; // interest added to debt at month end
  strikes: StrikeReason[];
  scoreBefore: number;
  scoreAfter: number;
  coachLine: string;
};

/** Everything the game needs to know about a run. */
export type GameState = {
  seed: number; // decides the deck order; same seed = same run
  month: number; // 1-based month within the level
  jars: Jars; // this month's budget (also next month's starting values)
  wantsLeft: number; // Wants money not yet spent this month
  cash: number; // money in hand outside the jars
  emergencyFund: number;
  investments: number; // total put into SIP
  sipStreak: number; // months in a row with SIP > 0
  debt: number;
  happiness: number; // 0–100
  strikes: number;
  monthStrikes: StrikeReason[]; // strikes given this month
  monthChoices: MonthReport["choices"];
  monthBorrowed: number;
  monthOverspent: number; // spent this month beyond the Wants jar (from cash or savings)
  gigRuns: number; // Delivery rush rides done this month
  gigEarned: number; // total earned from rides this run
  /** Every decision from earlier months, so characters can remember what you did. */
  history: { cardId: string; accepted: boolean; month: number }[];
  aiCards: Card[]; // cards the AI Director wrote this run (kept so a resumed run replays them)
  status: "playing" | "level-complete" | "game-over";
};
