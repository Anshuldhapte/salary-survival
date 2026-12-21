// Welcome screen: three rules, Start (or Continue a saved run), and Settings.
// The game teaches the rest by playing.

import { rupees } from "@/lib/format";
import { Settings } from "lucide-react";
import { SETTINGS } from "@/lib/engine/settings";
import { LogoMark } from "./Logo";
import { useEffect, useRef } from "react";

type Props = {
  bestScore: number | null;
  savedMonth: number | null; // month of a saved run, or null if none
  onStart: () => void;
  onContinue: () => void;
  onSettings: () => void;
};

export default function Welcome({
  bestScore,
  savedMonth,
  onStart,
  onContinue,
  onSettings,
}: Props) {
  // Focus the main button for keyboard players, without scrolling the logo away on phones.
  const continueRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    (savedMonth !== null ? continueRef : startRef).current?.focus({
      preventScroll: true,
    });
  }, [savedMonth]);
  return (
    <div className="flex flex-1 flex-col justify-between p-6">
      <div className="pt-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold uppercase tracking-widest text-neutral-400">
            Level 1 · Fresher
          </p>
          <button
            onClick={onSettings}
            aria-label="Settings"
            className="flex h-11 min-w-11 items-center justify-center rounded-full bg-neutral-900 px-4 text-sm font-semibold"
          >
            <Settings aria-hidden size={16} className="mr-1.5" />
            Settings
          </button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <LogoMark size={72} className="shrink-0" />
          <h1 className="text-[2.6rem] font-black leading-[0.95]">
            <span className="bg-gradient-to-r from-amber-200 to-orange-400 bg-clip-text text-transparent">
              Salary
            </span>{" "}
            <span className="bg-gradient-to-r from-lime-200 to-emerald-300 bg-clip-text text-transparent">
              Survival
            </span>
          </h1>
        </div>
        <p className="mt-4 text-base text-neutral-300">
          First job. {rupees(SETTINGS.level1.salary)} in-hand. Rent is{" "}
          {rupees(SETTINGS.level1.rent)}, your friends have plans, and Mom wants
          to visit for Diwali. Survive {SETTINGS.level1.months} months without
          going broke.
        </p>

        <ol className="mt-6 space-y-3 text-[15px] leading-snug">
          <Rule n={1}>
            Payday: split your salary into five jars: Needs (rent, food), Wants
            (fun), Emergency fund, SIP (investing) and EMI (paying off debt).
          </Rule>
          <Rule n={2}>
            Walk the city. People will ask for money. Swipe right for yes, left
            for no. You get {SETTINGS.level1.cardSeconds} seconds (or turn on
            Relaxed mode in Settings). Each card shows what yes and no cost.
          </Rule>
          <Rule n={3}>
            End on a Money Health Score of {SETTINGS.passScore}+ (it runs
            300–900: savings, low debt, happiness and investing). Miss a
            payment, burn out or fall for a scam: that&apos;s a strike. Three
            and you&apos;re out.
          </Rule>
        </ol>
      </div>

      {/* Sticky, so Start is always on screen even on short phones. */}
      <div className="sticky bottom-0 -mx-6 space-y-3 bg-gradient-to-t from-neutral-950 via-neutral-950/95 to-transparent px-6 pb-4 pt-6">
        {bestScore !== null && (
          <p className="text-center text-neutral-300">
            Best score: <b className="text-white">{bestScore}</b>
          </p>
        )}
        {/* With a saved run, Continue is the main button and New game the second. */}
        {savedMonth !== null && (
          <button
            ref={continueRef}
            onClick={onContinue}
            className="h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98]"
          >
            Continue · Month {savedMonth}
          </button>
        )}
        <button
          ref={startRef}
          onClick={onStart}
          className={`h-14 w-full rounded-2xl text-lg font-bold active:scale-[0.98] ${
            savedMonth === null
              ? "bg-lime-300 text-neutral-950 shadow-[0_8px_30px_rgba(190,242,100,0.35)]"
              : "bg-neutral-900 text-white ring-2 ring-neutral-700"
          }`}
        >
          {savedMonth === null ? "Start" : "New game"}
        </button>
        <p className="text-center text-sm text-neutral-400">
          A game for learning. Not financial advice. All banks and brands are
          made up.
        </p>
        {(process.env.NEXT_PUBLIC_CLARITY_ID ||
          process.env.NEXT_PUBLIC_POSTHOG_KEY) && (
          <p className="mt-2 text-center text-xs text-neutral-500">
            Play-test build: we record anonymous gameplay (taps, screens,
            scores) to improve the game. No names or emails.
          </p>
        )}
      </div>
    </div>
  );
}

function Rule({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-sm font-bold text-lime-300">
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}
