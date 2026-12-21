"use client";
// Budget screen: five jar sliders, pre-filled, in ₹500 steps.
// A slider can never take more than the money still unallocated.

import { useState } from "react";
import { SETTINGS } from "@/lib/engine/settings";
import { budgetProblem, jarTotal } from "@/lib/engine/month";
import type { Jars } from "@/lib/engine/types";
import {
  CreditCard,
  House,
  PartyPopper,
  ShieldCheck,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { rupees } from "@/lib/format";
import { useFocusNoScroll } from "@/lib/useFocusNoScroll";

type Props = {
  month: number;
  salary: number;
  startJars: Jars;
  minimumDue: number;
  onDone: (jars: Jars) => void;
};

// Each jar has a Lucide icon (MIT), so the five rows can be told apart at a glance.
// and its own colour (icon chip, slider and left edge) so the screen reads as five jars.
const JARS: {
  key: keyof Jars;
  name: string;
  hint: string;
  Icon: LucideIcon;
  color: string;
}[] = [
  {
    key: "needs",
    name: "Needs",
    hint: "Rent, food, bills",
    Icon: House,
    color: "#38bdf8",
  },
  {
    key: "wants",
    name: "Wants",
    hint: "Fun money: what cards don't use goes on treats",
    Icon: PartyPopper,
    color: "#f472b6",
  },
  {
    key: "emergency",
    name: "Emergency fund",
    hint: "For surprises",
    Icon: ShieldCheck,
    color: "#fbbf24",
  },
  {
    key: "sip",
    name: "SIP",
    hint: "Monthly investing",
    Icon: TrendingUp,
    color: "#a3e635",
  },
  {
    key: "emi",
    name: "EMI",
    hint: "Pays off debt",
    Icon: CreditCard,
    color: "#fb923c",
  },
];

export default function Budget({
  month,
  salary,
  startJars,
  minimumDue,
  onDone,
}: Props) {
  const focusRef = useFocusNoScroll<HTMLButtonElement>(); // focus the main button without jumping to it
  const [jars, setJars] = useState<Jars>(startJars);
  const unallocated = salary - jarTotal(jars);
  const problem = budgetProblem(jars);

  // Moves one slider, capped so the jars never add up to more than the salary.
  const setJar = (key: keyof Jars, value: number) => {
    const max = jars[key] + unallocated;
    setJars({ ...jars, [key]: Math.min(value, max) });
  };

  // The floor each jar may not go below (shown as a warning, not a hard stop, for EMI).
  const floorFor = (key: keyof Jars) =>
    key === "needs" ? SETTINGS.needsFloor : key === "emi" ? minimumDue : 0;

  return (
    <div className="flex flex-1 flex-col p-6">
      <p className="pt-4 text-sm font-semibold uppercase tracking-widest text-neutral-400">
        Month {month} · Budget
      </p>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="font-semibold">Unallocated</span>
        <span
          className={`font-display text-2xl font-bold ${unallocated > 0 ? "text-lime-300" : "text-white"}`}
        >
          {rupees(unallocated)}
        </span>
      </div>
      <p className="text-sm text-neutral-400">
        Anything left unallocated stays as cash in hand.
      </p>
      {/* Tester feedback: players wanted a starting point. A common rule of thumb, not a rule of the game. */}
      <p className="mt-1 text-sm text-neutral-300">
        Tip: a common split is about half on needs, under a third on wants, the
        rest to savings and debt.
      </p>

      <div className="mt-4 flex-1 space-y-3">
        {JARS.map(({ key, name, hint, Icon, color }) => {
          const floor = floorFor(key);
          const danger = jars[key] < floor;
          return (
            <div
              key={key}
              style={{ borderLeftColor: danger ? undefined : color }}
              className={`rounded-xl border-l-4 p-3 ${danger ? "border-red-400 bg-red-950/40 ring-2 ring-red-400" : "bg-neutral-900"}`}
            >
              <div className="flex items-baseline justify-between">
                <span className="flex items-center gap-2 font-bold">
                  <span
                    aria-hidden
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{ background: `${color}33`, color }}
                  >
                    <Icon size={16} />
                  </span>
                  {danger && (
                    <span
                      aria-label="warning"
                      className="mr-1 inline-block h-2 w-2 rounded-full bg-red-500 align-middle"
                    />
                  )}
                  {name}
                </span>
                <span className="font-mono font-bold">
                  {rupees(jars[key])}{" "}
                  <span className="text-neutral-400">
                    {Math.round((jars[key] / salary) * 100)}%
                  </span>
                </span>
              </div>
              <input
                type="range"
                className="h-8 w-full cursor-pointer"
                style={{ accentColor: color }}
                min={0}
                max={salary}
                step={SETTINGS.sliderStep}
                value={jars[key]}
                onChange={(e) => setJar(key, Number(e.target.value))}
                aria-label={name}
              />
              <p
                className={`text-sm ${danger ? "font-semibold text-red-400" : "text-neutral-400"}`}
              >
                {danger
                  ? `At least ${rupees(floor)} needed`
                  : key === "emi" && minimumDue === 0
                    ? "No debt right now: anything here goes straight back to cash."
                    : hint}
              </p>
            </div>
          );
        })}
      </div>

      {/* Sticky, so the button (and why it is greyed out) is always in reach of a thumb. */}
      <div className="sticky bottom-0 -mx-6 mt-3 border-t border-white/10 bg-neutral-950/95 px-6 pt-3 backdrop-blur">
        {problem && (
          <p
            role="alert"
            className="mb-2 text-center font-semibold text-red-400"
          >
            {problem}
          </p>
        )}
        <button
          ref={focusRef}
          onClick={() => onDone(jars)}
          disabled={problem !== null}
          className="mb-4 h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98] disabled:opacity-40"
        >
          Looks good
        </button>
      </div>
    </div>
  );
}
