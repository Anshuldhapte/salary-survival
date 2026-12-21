"use client";
// Level end: either Level complete (with 0–3 stars) or Game over, plus Restart.

import { scoreParts, starsFor } from "@/lib/engine/score";
import { SETTINGS } from "@/lib/engine/settings";
import type { GameState } from "@/lib/engine/types";
import { rupees } from "@/lib/format";
import { track } from "@/lib/analytics";
import { useFocusNoScroll } from "@/lib/useFocusNoScroll";

// A Google Form (or any form) link for play-testers. Set it in .env.local / Vercel.
// Our playtest form (public link, not a secret); an env var can point it elsewhere.
const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL || "https://docs.google.com/forms/d/e/1FAIpQLSdgazit2DKZgddMdOXunhPGt3qQqR4goHMZ3NHeFqcmZaLFpw/viewform";

// What to try next run, for each part of the score.
const ADVICE = {
  safety: "Next run: grow the emergency fund. It's the biggest part of the score.",
  debt: "Next run: avoid borrowing. Debt grows every month and drags the score down.",
  happiness: "Next run: keep some fun money and say yes to friends sometimes. Mood counts too.",
  investing: "Next run: keep a SIP going every month, even a small one. The streak counts.",
} as const;
type Part = keyof typeof ADVICE;

/** The score part that cost the most points (after weights), so the advice aims at it. */
function weakestPart(state: GameState): Part {
  const parts = scoreParts(state);
  const w = SETTINGS.scoreWeights;
  const lost = (p: Part) => (1 - parts[p]) * w[p];
  return (Object.keys(ADVICE) as Part[]).reduce((a, b) => (lost(b) > lost(a) ? b : a));
}

// tripCost: what Mom's Diwali trip cost after the last month (0 if she didn't come).
type Props = { state: GameState; score: number; tripCost: number; bestScore: number | null; isNewBest: boolean; onRestart: () => void };

export default function LevelEnd({ state, score, tripCost, bestScore, isNewBest, onRestart }: Props) {
  const focusRef = useFocusNoScroll<HTMLButtonElement>(); // focus the main button without jumping to it
  const won = state.status === "level-complete";
  const stars = starsFor(score);
  const momCame = state.history.some((h) => h.cardId === SETTINGS.story.tripId);
  const nextStar = SETTINGS.starScores.find((s) => s > score); // the next star's score, if any
  const advice = ADVICE[weakestPart(state)];

  return (
    <div className="flex flex-1 flex-col justify-between p-6 text-center">
      <div className="pt-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-neutral-400">Level 1 · Fresher</p>
        <h1 className={`mt-2 bg-clip-text text-5xl font-black text-transparent ${won ? "bg-gradient-to-r from-amber-200 via-lime-200 to-emerald-300" : "bg-gradient-to-r from-rose-300 to-orange-300"}`}>
          {won ? "You survived." : "Run over."}
        </h1>
        <p className="mt-2 text-lg text-neutral-400">
          {won
            ? "Four months of salary, and you're still standing."
            : state.strikes >= SETTINGS.maxStrikes
              ? "Three strikes. Better here than with real rupees."
              : `You made it to month ${SETTINGS.level1.months}, but you needed a score of ${SETTINGS.passScore}.`}
        </p>
        {!won && <p className="mx-auto mt-2 max-w-sm font-semibold text-lime-200">{advice}</p>}

        {/* The year's goal decides the story ending (separate from the score). */}
        <p className="mt-4 rounded-2xl bg-amber-300/10 p-3 font-semibold text-amber-200">
          {momCame
            ? `Mom came to the city for Diwali (her trip cost ${rupees(tripCost)}). She hasn't stopped telling the colony.`
            : "Mom: \"Next Diwali, beta. Save a little more and I'll come.\""}
        </p>

        {won && (
          <>
            <p role="img" className="mt-6 text-5xl text-amber-300 drop-shadow-[0_4px_16px_rgba(251,191,36,0.5)]" aria-label={`${stars} of 3 stars`}>
              {[1, 2, 3].map((n) => (n <= stars ? "★" : "☆")).join(" ")}
            </p>
            {/* Say how stars work, so the next run has a target. */}
            <p className="mt-2 text-sm text-neutral-400">
              Stars at {SETTINGS.starScores.join(", ")} points.
              {nextStar !== undefined ? ` ${nextStar - score} more for the next one. ${advice}` : " All three. Nicely done."}
            </p>
          </>
        )}

        <div className="mt-6 rounded-3xl bg-gradient-to-br from-fuchsia-600 via-violet-600 to-indigo-700 p-5 text-white shadow-[0_12px_40px_rgba(168,85,247,0.35)]">
          <p className="text-sm font-semibold text-white/80">Money Health Score</p>
          <p className="text-6xl font-black">{score}</p>
          {isNewBest ? (
            <p className="font-bold text-lime-300">New best score!</p>
          ) : (
            bestScore !== null && <p className="text-white/75">Best: {bestScore}</p>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
          <Stat label="Emergency" value={rupees(state.emergencyFund)} />
          <Stat label="Invested" value={rupees(state.investments)} />
          <Stat label="Debt" value={rupees(state.debt)} />
        </div>
      </div>

      {/* Play-test feedback (Milestone 3 proof): shown only when a form link is set. */}
      {FEEDBACK_URL && (
        <a
          href={FEEDBACK_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("feedback_click", { score })}
          className="mb-3 flex h-12 w-full items-center justify-center rounded-2xl text-base font-bold text-lime-300 ring-2 ring-lime-300/60"
        >
          Tell us what you thought (1 min)
        </a>
      )}
      <button ref={focusRef} onClick={onRestart} className="mb-4 h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98]">
        Play again
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-neutral-900 p-2">
      <p className="text-neutral-400">{label}</p>
      <p className="font-bold">{value}</p>
    </div>
  );
}
