# Salary Survival

A 12-minute mobile web game about your first year of salary in an Indian city.
An AI Event Director learns your money habits and aims next month's cards at your weak spot.
Full design: `Doc/MVP.md`.

## Core rule
Code decides everything that counts: money, interest, meters, score, strikes, wins and endings.
The AI only writes text: cards and coach lines today (planned, not built: judge scores 0–3 and the Future You message).
Every AI output is JSON checked against a schema. Money effects are clamped to the range code allows.
An invalid reply is retried once, then a hand-written card from the pool is used instead.

## Monthly loop (about 60 s)
1. Payday: a bank SMS, and the salary fills the Unallocated bar.
2. Rebalance: five jars (Needs, Wants, Emergency fund, SIP, EMI). Sliders move in ₹500 steps and rent and EMI have floors. From month 2 the jars keep last month's values.
3. Life happens in a small 3D city (three.js, `components/city`): walk to people to open their 2–3 timed swipe cards (right = accept, left = decline), Mom phones, then walk home. Planned, not built: one typed Talk it out card per level, judged by the AI.
   Optional side hustle: the Swiggo hub opens Delivery rush (`components/gig`), a lane-runner ride; the engine pays it (`lib/engine/gig.ts`), capped, and it costs mood.
4. Month end: the meters animate, the score updates and the coach gives one line.
5. Next month's cards are fetched during month end, so the player never waits.

## Levels (4 months each)
| Level | Salary | Rent | Boss event | Timer |
| --- | --- | --- | --- | --- |
| 1 Fresher | ₹35,000 | ₹12,000 | Pre-approved credit card | 10 s, 2 cards |
| 2 Independent | ₹42,000 | ₹18,000 | First card bill with interest | 8 s |
| 3 Family | ₹48,000 (₹8,000 sent home) | — | Layoff month, no salary | 6 s, 3 cards |
The engine scales event costs by up to ±20% based on the score.

## Meters and score
- Money: cash in hand plus the jars. Debt: card, pay-later and EMIs, with interest added monthly.
- Happiness (0–100): declining a plan costs 5–15. Below 30, friends stop inviting you. At 0 you burn out.
- Money Health Score (300–900): Safety 35%, Debt 25%, Happiness 25%, Investing (SIP streak) 15%.
- Each level gives 1–3 stars.

## Strikes, win and lose
- Strike: a missed rent or EMI payment, burnout, or falling for a scam (saying the on-screen OTP).
- The third strike ends the run.
- Win: reach month 12 with a score of 700+ and an emergency fund covering 3 months of essentials.
- Five endings, picked by code: Planner, Balanced One, Hustler, Big Spender, Burnout.

## Stack
- Next.js (App Router), TypeScript and Tailwind, deployed on Vercel.
- AI calls go through `lib/ai/provider.ts` only: Claude with `ANTHROPIC_API_KEY`, or Google Gemini (free tier) with `GEMINI_API_KEY`.
- RAG: 10 tagged JSON entries (`data/library.json`), searched by tag on the server. About 60 is the plan.
- Storage: browser storage for progress; PostHog for anonymous event logs (`lib/analytics.ts`, off without a key).

## Working rules
- Mobile-first, one thumb. Test every screen at 390 px wide. Tap targets must be at least 44 px.
- Every game number (salaries, rents, timers, weights, thresholds) lives in `lib/engine/settings.ts`. Never hard-code one elsewhere.
- No API keys in browser code. AI calls happen only in server routes, with keys read from env vars.
- Keep files small, with one job each, and add plain-English comments that explain why. Each of us must explain every part alone in the viva.
- The engine is plain TypeScript with no React, so it can be tested by the bot simulation.
- Brands are fictional (Bharosa Bank, Swiggo, FlexiPay Later, ShopKart). There is no real data, and fake OTP and account numbers are generated on screen.
- Card text is 15 words or fewer. The tone is witty, never preachy.
- Engine randomness comes only from the run's seed (`lib/engine/rng.ts`). Saves (`lib/save.ts`) are versioned JSON: change the shape → bump `SAVE_VERSION` + add a migration.
- Sound, shake and flash come from one tier table in `lib/feedback.ts` (respect reduce motion). Scope and cuts live in `JAM.md`.

## Checks (run before saying something works)
- `npx tsx scripts/test-engine.ts` (cards, shuffle, replay, saves) and `npx tsx scripts/simulate.ts` (overspending must fail Level 1).
- After changing an AI prompt: `npx tsx scripts/sample-ai.ts` writes a review sheet the team must approve before release (the human review gate). `--dry` needs no key.
- `npx tsc --noEmit`, `npx eslint .`, and `npm run build`.
