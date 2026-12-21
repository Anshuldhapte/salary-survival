"use client";
// Month end: the three meters, the Money Health Score and one coach line.
// Feel: the score counts up (or down) from last month's value, easing out.

import { useEffect, useState } from "react";
import { SETTINGS } from "@/lib/engine/settings";
import type { GameState, MonthReport, StrikeReason } from "@/lib/engine/types";
import { rupees } from "@/lib/format";
import type { AiCoach } from "@/lib/coachClient";
import { goalMet } from "@/lib/engine/story";
import { useFocusNoScroll } from "@/lib/useFocusNoScroll";

// Each strike in plain words.
const STRIKE_WORDS: Record<StrikeReason, string> = {
  "missed-emi": "EMI below the minimum due",
  burnout: "burnout (mood hit 0)",
  scam: "read out the OTP",
};

// aiCoach: the AI's line, once it arrives (null until then, or if the AI is off).
type Props = { state: GameState; report: MonthReport; aiCoach: AiCoach | null; reduceMotion: boolean; onNext: () => void };

/** Animates a number from `from` to `to` over `ms`, easing out (fast, then settling). */
function useCountUp(from: number, to: number, ms: number, skip: boolean): number {
  const [value, setValue] = useState(skip ? to : from);
  useEffect(() => {
    if (skip) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3; // ease-out cubic
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to, ms, skip]);
  return value;
}

export default function MonthEnd({ state, report, aiCoach, reduceMotion, onNext }: Props) {
  const focusRef = useFocusNoScroll<HTMLButtonElement>(); // focus the main button without jumping to it
  const [showTip, setShowTip] = useState(false);
  const shownScore = useCountUp(report.scoreBefore, report.scoreAfter, 900, reduceMotion);
  const money = state.cash + state.emergencyFund + state.investments;
  const change = report.scoreAfter - report.scoreBefore;
  const finished = state.status !== "playing";

  return (
    <div className="flex flex-1 flex-col p-6">
      <p className="pt-4 text-sm font-semibold uppercase tracking-widest text-neutral-400">Month {report.month} · Month end</p>

      {/* Money Health Score */}
      <div className="mt-4 rounded-3xl bg-gradient-to-br from-fuchsia-600 via-violet-600 to-indigo-700 p-5 text-white shadow-[0_12px_40px_rgba(168,85,247,0.35)]">
        <p className="text-sm font-semibold text-white/80">Money Health Score</p>
        <p className="text-6xl font-black tabular-nums" aria-label={`Score ${report.scoreAfter}`}>{shownScore}</p>
        <p className={`font-bold ${change >= 0 ? "text-lime-300" : "text-red-300"}`}>
          {change >= 0 ? "▲" : "▼"} {Math.abs(change)} this month
        </p>
      </div>

      {/* The three meters */}
      <div className="mt-4 space-y-3">
        <Meter label="Money" value={rupees(money)} detail={`Cash ${rupees(state.cash)} · Emergency ${rupees(state.emergencyFund)} · SIP ${rupees(state.investments)}`} />
        {/* Called Mood everywhere (the city showed "Mood"); the work-stress drop is named so
            the number lower than the city's is explained. */}
        <Meter
          label="Mood"
          value={`${state.happiness}/100`}
          bar={state.happiness}
          danger={state.happiness < SETTINGS.lowHappiness}
          detail={`Work stress took ${SETTINGS.monthlyHappinessDrain} at month end. Fun money and plans with friends lift it.`}
        />
        <Meter label="Debt" value={rupees(state.debt)} danger={state.debt > 0} detail={report.interest > 0 ? `+${rupees(report.interest)} interest this month` : undefined} />
      </div>

      {/* The year's goal: say so the moment it's reached, and say what it pays for. */}
      {report.tripCost > 0 ? (
        <p className="mt-4 rounded-2xl bg-amber-300/10 p-3 font-semibold text-amber-200">
          Diwali! Mom came to the city. Her trip cost {rupees(report.tripCost)}, paid from your savings.
        </p>
      ) : (
        !finished &&
        goalMet(state) && (
          <p className="mt-4 rounded-2xl bg-amber-300/10 p-3 font-semibold text-amber-200">
            ✓ Goal reached: you have {rupees(SETTINGS.story.goalAmount)} for Mom&apos;s Diwali trip. Keep it till month{" "}
            {SETTINGS.level1.months}: her trip costs {rupees(SETTINGS.story.tripCost)}.
          </p>
        )
      )}

      {/* Strikes */}
      <div role="img" className="mt-4 flex items-center justify-center gap-2" aria-label={`${state.strikes} of ${SETTINGS.maxStrikes} strikes`}>
        <span className="text-sm font-semibold uppercase tracking-widest text-neutral-400">Strikes</span>
        {Array.from({ length: SETTINGS.maxStrikes }, (_, i) => (
          <span key={i} className={`h-3 w-8 rounded-full ${i < state.strikes ? "bg-red-500" : "bg-neutral-800"}`} />
        ))}
      </div>

      {/* Name this month's strikes, so the bar filling up is never a mystery. */}
      {report.strikes.length > 0 && (
        <p role="alert" className="mt-2 text-center font-semibold text-red-300">
          New strike: {report.strikes.map((s) => STRIKE_WORDS[s]).join(", ")}
          <span className="block text-sm font-normal text-neutral-400">
            A strike costs no points by itself, but {SETTINGS.maxStrikes} strikes end the run.
          </span>
        </p>
      )}

      {/* Coach line: the rule-based line at once; the AI's line replaces it when it arrives. */}
      <div className="mt-4 rounded-2xl border-l-4 border-cyan-300 bg-neutral-900 p-4" aria-live="polite">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">Coach</p>
        <p key={aiCoach ? "ai" : "rule"} className={`mt-1 text-lg ${aiCoach && !reduceMotion ? "screen-enter" : ""}`}>
          {aiCoach?.line ?? report.coachLine}
        </p>
        {aiCoach && (
          <>
            {/* Source chip: opens the library entry the coach based its advice on (RAG, visible). */}
            <button
              onClick={() => setShowTip(!showTip)}
              aria-expanded={showTip}
              className="mt-2 min-h-11 rounded-full bg-neutral-800 px-4 text-sm font-semibold text-lime-300"
            >
              Source: {aiCoach.source} {showTip ? "▴" : "▾"}
            </button>
            {showTip && (
              <p className="mt-2 rounded-xl bg-neutral-950 p-3 text-sm text-neutral-300">
                {aiCoach.tip}{" "}
                <a href={aiCoach.url} target="_blank" rel="noopener noreferrer" className="inline-block min-h-11 py-3 font-semibold text-lime-300 underline">
                  Read on {aiCoach.source}
                </a>
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex-1" />
      <button onClick={onNext} ref={focusRef} className="mt-4 mb-4 h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98]">
        {finished ? "See results" : "Next month"}
      </button>
    </div>
  );
}

type MeterProps = { label: string; value: string; detail?: string; bar?: number; danger?: boolean };

function Meter({ label, value, detail, bar, danger }: MeterProps) {
  return (
    <div className={`rounded-xl bg-neutral-900 p-3 ${danger ? "ring-2 ring-red-400" : ""}`}>
      <div className="flex items-baseline justify-between">
        <span className="font-bold">{label}</span>
        <span className={`font-mono text-lg font-bold ${danger ? "text-red-400" : ""}`}>{value}</span>
      </div>
      {bar !== undefined && (
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-neutral-800">
          <div className={`h-full transition-[width] duration-700 ${danger ? "bg-red-500" : "bg-lime-300"}`} style={{ width: `${bar}%` }} />
        </div>
      )}
      {detail && <p className="mt-1 text-sm text-neutral-400">{detail}</p>}
    </div>
  );
}
