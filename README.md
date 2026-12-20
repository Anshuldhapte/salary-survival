# Salary Survival

A 12-minute mobile web game about your first salary in an Indian city. Budget ₹35,000 into five jars, walk a small 3D city where friends, family, your landlord and HR ask for money, and survive four months without going broke. An AI Event Director learns your habits and aims next month's cards at your weak spot.

Made for the Mesa PGP in Venture Building AI Hackathon (Basic track) by Akassh and Anshul. A game for learning, not financial advice. All banks, apps and brands are made up.

## Play it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000 on a phone-sized window (the game is designed for 390 px wide, one thumb).

## How it works

**Code decides everything that counts; the AI only writes words.**

| Part | Code decides | The AI writes |
| --- | --- | --- |
| Event Director (`app/api/director`) | Which habit to aim at (debt, thin emergency fund, saying yes to everything, isolation, lifestyle creep), the cost range, and checks every card | Who asks, the one-line ask, button labels and the lesson |
| Month-end coach (`app/api/coach`) | The facts of the month, the point to make, and which library tips fit | One line about the player's own choices, plus which tip it used (shown as a "Source: RBI" chip) |

Every AI reply is JSON checked against a schema. Money and mood are clamped to ranges set in `lib/engine/settings.ts`, and the AI may not write numbers of its own. An invalid reply is retried once, then the hand-written cards or rule-based coach line are used. **Without an API key the whole game still works** on the hand-written content.

```
app/            Next.js pages and the two AI server routes
components/     Screens (Budget, City, Month end, Delivery rush...)
lib/engine/     The rules in plain TypeScript: money, score, strikes, Director and coach checks
lib/ai/         The only code that talks to an AI provider (provider.ts) and the prompts
data/           Hand-written cards, the tip library (RAG), story lines
scripts/        test-engine.ts (rules) and simulate.ts (bot players)
```

## Checks

```bash
npx tsx scripts/test-engine.ts   # rules, saves, Director and coach checks
npx tsx scripts/simulate.ts      # an overspender must fail Level 1
npx tsc --noEmit && npx eslint . && npm run build
```

## Settings (all optional)

Copy `.env.example` to `.env.local`. With nothing set, the game runs on hand-written content and sends no analytics.

| Name | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the AI Director and coach (server only) |
| `AI_MODEL` | Which model writes (default `claude-opus-5-5`) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Use Google Gemini instead (free tier); only when there is no Anthropic key |
| `NEXT_PUBLIC_FEEDBACK_URL` | A feedback form link shown at the end of a level |
| `NEXT_PUBLIC_CLARITY_ID`, `NEXT_PUBLIC_POSTHOG_KEY` | Play-test analytics |

Asset credits are in `CREDITS.md`. Design notes are in `Doc/MVP.md`.
