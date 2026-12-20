// The human review gate (component map, "Team" row). Run with:  npx tsx scripts/sample-ai.ts
// Writes a batch of real AI cards and coach lines into a review sheet, so the team can read
// them and approve the prompt BEFORE it goes live. Needs ANTHROPIC_API_KEY or GEMINI_API_KEY in .env.local.
//
// It uses the same prompts, the same provider file and the same checks as the live routes,
// so what the team reads is what a player would get.
//   --dry   checks the test players only, without calling the AI (no key needed)

import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import cardsData from "../data/cards-level1.json";
import { COACH_SYSTEM, coachRequest } from "../lib/ai/coachPrompt";
import { DIRECTOR_SYSTEM, directorRequest, tipsFor } from "../lib/ai/directorPrompt";
import { checkCoach, coachSchema, coachTags, type CoachFacts } from "../lib/engine/coachAi";
import { checkCards, DRAFT_SCHEMA, pickTarget, type PastChoice, type WeakSpot } from "../lib/engine/director";
import { newGame } from "../lib/engine/month";
import { SETTINGS } from "../lib/engine/settings";
import type { Card, GameState } from "../lib/engine/types";

const BATCHES = 3; // replies per test player: 5 players x 3 x 2 cards = 30 cards
const ATTEMPTS = 2; // the live routes also retry once
const PAUSE_MS = 7_000; // between calls: free tiers allow only a few calls a minute
const CARDS = cardsData as Card[];

/** Six past decisions on real cards, the first `yes` of them accepted. */
const past = (yes: number): PastChoice[] =>
  CARDS.slice(0, 6).map((c, i) => ({ character: c.character, text: c.text, accepted: i < yes, month: Math.floor(i / 2) + 1 }));

// One test player per weak spot, so every kind of card gets read.
const healthy: Partial<GameState> = { debt: 0, emergencyFund: SETTINGS.essentialsPerMonth * 2, happiness: 70 };
const PLAYERS: { spot: WeakSpot; state: Partial<GameState>; past: PastChoice[] }[] = [
  { spot: "debt", state: { ...healthy, debt: 12_000 }, past: past(3) },
  { spot: "yes-to-everything", state: healthy, past: past(6) },
  { spot: "thin-buffer", state: { ...healthy, emergencyFund: 0 }, past: past(3) },
  { spot: "isolation", state: { ...healthy, happiness: 35 }, past: past(1) },
  { spot: "lifestyle-creep", state: healthy, past: past(3) },
];

/** The month's facts for the coach, for the same test player. */
const factsFor = (s: GameState, choices: PastChoice[]): CoachFacts => ({
  month: 3,
  choices: choices.slice(4).map((p) => ({ who: p.character, text: p.text, answer: p.accepted ? "yes" : "no" })),
  borrowed: 0,
  overspent: 0,
  interest: Math.round(s.debt * SETTINGS.debtInterestRate),
  strikes: [],
  scoreBefore: 600,
  scoreAfter: 615,
  happiness: s.happiness,
  emergencyMonths: Math.round((s.emergencyFund / SETTINGS.essentialsPerMonth) * 10) / 10,
  sipStreak: 1,
  debt: s.debt,
  point: s.debt > 0 ? "Pay down the debt first: interest grows every month." : "Put something in the emergency fund before the fun starts.",
});

async function main() {
  const dry = process.argv.includes("--dry");
  const players = PLAYERS.map((p) => {
    const state: GameState = { ...newGame(1), month: 4, ...p.state };
    return { ...p, state, target: pickTarget(state, p.past) };
  });
  // If the engine's rules change, a test player may stop showing its weak spot: say so.
  for (const p of players) {
    if (p.target.weakSpot !== p.spot) throw new Error(`Test player "${p.spot}" now triggers "${p.target.weakSpot}"`);
  }
  // Approval belongs to one exact prompt and model: change either and the sheet is out of date.
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  // Loaded after .env.local, because the provider reads its settings when it loads.
  const { aiEnabled, aiModel, askJson } = await import("../lib/ai/provider");
  const model = aiEnabled() ? aiModel() : "no AI key";
  const version = createHash("sha256").update(DIRECTOR_SYSTEM + COACH_SYSTEM + model).digest("hex").slice(0, 8);
  const file = `Doc/prompt-review-${version}.md`;
  if (dry) return console.log(`PASS  all ${players.length} test players hit their weak spot. Prompt version ${version}.`);
  if (!aiEnabled()) throw new Error("No ANTHROPIC_API_KEY or GEMINI_API_KEY in .env.local, so the AI can't write samples.");
  if (existsSync(file)) throw new Error(`${file} already exists. Delete it first if you want a new batch.`);

  const rows: string[] = [];
  const cell = (s: string) => s.replaceAll("|", "/").replaceAll("\n", " ");
  let asked = 0, firstTry = 0, failed = 0;

  /** Asks up to twice, like the live routes, and counts how often the check passes. */
  async function ask<T>(call: () => Promise<unknown>, check: (reply: unknown) => T | null): Promise<T | null> {
    asked++;
    for (let i = 1; i <= ATTEMPTS; i++) {
      await new Promise((r) => setTimeout(r, PAUSE_MS));
      const ok = check(await call());
      if (ok) {
        if (i === 1) firstTry++;
        return ok;
      }
    }
    failed++;
    return null;
  }

  for (const p of players) {
    for (let b = 0; b < BATCHES; b++) {
      const cards = await ask(
        () => askJson(DIRECTOR_SYSTEM, directorRequest(p.state.month, p.target, p.past), DRAFT_SCHEMA),
        (r) => checkCards(r, p.target, p.state.month),
      );
      for (const c of cards ?? [])
        rows.push(`| ${rows.length + 1} | ${p.spot} | ${c.character}: ${cell(c.text)} | ${cell(c.accept.label)} / ${cell(c.decline.label)} | ${cell(c.lesson)} |  |  |`);
    }
    const facts = factsFor(p.state, p.past);
    const tips = tipsFor(coachTags(facts));
    const ids = tips.map((t) => t.id);
    const line = await ask(
      () => askJson(COACH_SYSTEM, coachRequest(facts, tips), coachSchema(ids), SETTINGS.coach.timeoutMs),
      (r) => checkCoach(r, facts, ids),
    );
    if (line) rows.push(`| ${rows.length + 1} | ${p.spot} | Coach: ${cell(line.line)} | – | tip: ${line.tipId} |  |  |`);
    console.log(`${p.spot}: done`);
  }
  if (rows.length === 0) throw new Error("Every AI call failed, so there is nothing to review. Check the key and its credit.");

  writeFileSync(
    file,
    `# Prompt review ${version}

The human review gate: read every line, then approve or reject this prompt version.

- Written: ${new Date().toISOString().slice(0, 10)} · Model: ${model}
- Passed code's check on the first try: ${firstTry} of ${asked} replies · Failed twice (player gets hand-written text): ${failed}
- Reviewed by:
- **Decision (approve / reject):**

Reject a line if it is preachy, confusing, out of character, unkind, or teaches something wrong.

| # | Weak spot | What the player reads | Yes / No buttons | Lesson | OK? (y/n) | What to fix |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join("\n")}
`,
  );
  console.log(`\nWrote ${rows.length} lines to ${file}. Read them and fill in the last two columns.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
