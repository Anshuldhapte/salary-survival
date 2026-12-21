// Every game number lives here, so balancing the game means editing one file.
// Nothing else in the code should hard-code a rupee amount, timer or threshold.

export const SETTINGS = {
  // ---- Level 1: Fresher ----
  level1: {
    months: 4, // a level is 4 months long
    salary: 35_000, // in-hand salary credited every month
    rent: 12_000, // PG rent, paid from the Needs jar
    cardsPerMonth: 2, // swipe cards shown each month
    cardSeconds: 10, // time to decide on one card
  },

  // ---- AI Event Director (lib/engine/director.ts, app/api/director) ----
  // The AI only writes the words. Code picks the weak spot, the cost range, and clamps
  // every number the AI proposes to these bounds.
  director: {
    firstAiMonth: 2, // month 1 always uses hand-written cards (nothing to learn from yet)
    maxWords: 15, // card text length
    maxLabelChars: 18, // button labels
    maxLessonWords: 20,
    acceptHappiness: [-6, 15], // what saying yes may do to happiness
    declineHappiness: [-15, 3], // what saying no may do to happiness
    // Cost ranges (₹, what saying yes costs) for each weak spot the Director can aim at.
    costRange: {
      "yes-to-everything": [2_500, 9_000],
      "thin-buffer": [2_000, 6_000],
      debt: [3_000, 10_000],
      isolation: [500, 2_500],
      "lifestyle-creep": [3_000, 12_000],
    },
    costStep: 100, // costs are rounded to this
    timeoutMs: 15_000, // give up on the AI after this and use the hand-written cards
  },

  // ---- AI month-end coach (lib/engine/coachAi.ts, app/api/coach) ----
  coach: {
    maxWords: 25, // the coach line, one or two short sentences
    timeoutMs: 8_000, // after this the rule-based line simply stays
    helpline: 1930, // India's cyber-fraud helpline: the coach may always say it
  },

  // ---- Budget sliders ----
  sliderStep: 500, // sliders snap in ₹500 steps
  // The split the Budget screen starts with, so one tap on "Looks good" works.
  defaultJars: {
    needs: 18_000, // rent ₹12,000 + food and bills ₹6,000
    wants: 6_000,
    emergency: 6_000,
    sip: 3_000,
    emi: 2_000,
  },
  // Rent and essentials: Needs can never be set below this.
  needsFloor: 18_000,

  // ---- What the jars do each month ----
  essentialsPerMonth: 18_000, // rent + food + bills; the emergency-fund target is 3x this
  emergencyMonthsTarget: 3,
  // Money put in the EMI jar pays debt down. Leftover EMI money goes back to cash.
  // Wants money not spent on cards is spent on everyday treats (food delivery, outings):
  // it does not come back as savings.
  debtInterestRate: 0.03, // 3% a month on unpaid debt (a typical card rate)

  // ---- Happiness (0–100) ----
  startHappiness: 60,
  // Each ₹1,000 in the Wants jar adds this much happiness, up to wantsHappinessCap.
  happinessPer1000Wants: 3,
  wantsHappinessCap: 15,
  monthlyHappinessDrain: 10, // work stress: happiness falls this much every month
  lowHappiness: 30, // below this the coach warns you
  burnoutResetHappiness: 30, // happiness after a burnout recovery
  burnoutRecoveryCost: 10_000, // the forced spend when you burn out (a trip home, days off)

  // ---- Strikes ----
  maxStrikes: 3,
  // If you owe money, the EMI jar must cover at least this share of it (min ₹500),
  // like a card's "minimum amount due". Less than that = a missed-EMI strike.
  minDueShare: 0.05,
  minDueFloor: 500,

  // ---- Money Health Score (300–900) ----
  scoreMin: 300,
  scoreMax: 900,
  scoreWeights: { safety: 0.35, debt: 0.25, happiness: 0.25, investing: 0.15 },
  // Debt part scores 0 when debt reaches this many months of salary.
  debtWorstMonthsOfSalary: 1,
  // Level 1 is cleared by finishing month 4 with fewer than 3 strikes AND
  // a score of at least passScore (the MVP's win bar). The score then decides the stars.
  passScore: 700,
  starScores: [700, 750, 800], // 1, 2 and 3 stars

  // ---- Starting money ----
  startCash: 0,
  startEmergency: 0,
  startDebt: 0,

  // ---- Story (Level 1) ----
  story: {
    // The year's goal: Mom visits for Diwali if, at the end of the level, cash + emergency
    // fund reach this much (train tickets, her stay, sweets). It changes the ending, not the score.
    goalAmount: 25_000,
    scamMonth: 2, // the month a stranger at the bus stop asks for your OTP
    scamLoss: 8_000, // what the fraudster takes if you read out the OTP
    scamId: "scam-kyc", // how the scam is recorded in the month's choices
    // Mom's Diwali trip is paid at the end of the level if you saved for it (tickets, her stay).
    tripCost: 12_000,
    tripId: "mom-diwali-trip", // recorded in the run's history when the trip happens
    // The ShopKart sale: one impulse buy a month, if you want it.
    shopCost: 3_000,
    shopHappiness: 4,
    shopId: "shop-sale",
  },

  // ---- Side hustle: the Delivery rush mini-game (lib/engine/gig.ts) ----
  gig: {
    runsPerMonth: 2, // rides you can do each month
    runSeconds: 45, // length of one ride
    perDelivery: 200, // pay per order delivered
    perCoin: 5, // each ₹ coin grabbed on the road
    maxPerRun: 1_500, // one ride never pays more than this
    moodCost: 4, // happiness lost per ride: hustling is tiring
    crashSeconds: 3, // time lost when you hit something
    startSpeed: 14, // metres per second at the start of a ride
    topSpeed: 24, // speed by the end of the ride
    deliveryEverySeconds: 6, // a drop-off point appears this often
    trafficSpeed: 7, // moving cars and autos drive about this fast (slower than you)
    magnetSeconds: 6, // how long the coin magnet lasts
    magnetEverySeconds: 14, // a magnet appears about this often
    starShares: [0.4, 0.65, 0.9], // share of the per-ride max earned for 1, 2 and 3 stars
  },

  // ---- 3D city (how walking feels; no money here) ----
  city: {
    walkSpeed: 4.2, // metres per second at full joystick: a jog (the run clip's pace); a light tilt walks
    speedUp: 7, // how quickly you reach that speed (higher = snappier)
    slowDown: 10, // how quickly you stop when you let go
    turnRate: 14, // how quickly the body turns to face where it walks
    // Pedestrians strolling up and down quiet pavement (path: from x, z to x, z; pace m/s).
    strollers: [
      { model: "woman_suit", path: [-22, -3.3, -10, -3.3], pace: 1.2 },
      { model: "man_hoodie", path: [-3.3, 7, -3.3, 22], pace: 1.35 },
      { model: "woman_casual", path: [7, -3.3, 21, -3.3], pace: 1.1 },
    ],
    reachRadius: 1.8, // how close you must walk to a person or door to meet them
    phoneRingSeconds: 4, // Mom's call rings this long after you step into the city
  },
} as const;
