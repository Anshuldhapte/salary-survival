"use client";
// Payday screen: a bank SMS arrives, coins burst out, and the salary fills the Unallocated bar.
// (The coin sound and a light shake come from Game's "payday" feedback.)

import { useEffect, useState } from "react";
import { rupees } from "@/lib/format";
import { SETTINGS } from "@/lib/engine/settings";

type Props = { month: number; salary: number; reduceMotion: boolean; onNext: () => void };

// Where each coin flies: horizontal drift (px) and delay (s). Fixed, so it looks the same every time.
const COINS = [
  [-90, 0], [-40, 0.05], [10, 0.1], [60, 0.03], [100, 0.12], [-120, 0.15], [-10, 0.2], [80, 0.22],
];

export default function Payday({ month, salary, reduceMotion, onNext }: Props) {
  // Starts empty, then fills shortly after, so the CSS transition plays.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFilled(true), reduceMotion ? 0 : 300);
    return () => clearTimeout(t);
  }, [reduceMotion]);

  return (
    <div className="relative flex flex-1 flex-col justify-between overflow-hidden p-6">
      <div className="pt-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-neutral-400">
          Month {month} of {SETTINGS.level1.months} · Payday
        </p>
        <h1 className="mt-2 bg-gradient-to-r from-amber-200 via-lime-200 to-emerald-300 bg-clip-text text-4xl font-black text-transparent">Salary day!</h1>

        {/* The SMS bubble slides in */}
        <div className="sms-in mt-5 rounded-2xl rounded-tl-sm bg-neutral-900 p-4 shadow-sm ring-1 ring-cyan-300/25">
          <p className="text-sm font-semibold text-cyan-300">BHRSBK · now</p>
          <p className="mt-1 text-lg">{rupees(salary)} credited to A/c XX4417 on salary. Avl bal updated. — Bharosa Bank</p>
        </div>

        {/* The Unallocated bar, with coins bursting up from it */}
        <p className="mt-10 font-semibold">Unallocated</p>
        <div className="relative mt-2">
          {!reduceMotion && (
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-0">
              {COINS.map(([x, delay], i) => (
                <span
                  key={i}
                  className="coin absolute text-2xl font-black text-lime-300"
                  style={{ "--x": `${x}px`, animationDelay: `${delay + 0.3}s` } as React.CSSProperties}
                >
                  ₹
                </span>
              ))}
            </div>
          )}
          <div className="h-10 overflow-hidden rounded-xl bg-neutral-800">
            <div
              className="flex h-full items-center justify-end bg-lime-300 pr-3 font-bold text-neutral-950 transition-[width] duration-1000 ease-out"
              style={{ width: filled ? "100%" : "0%" }}
            >
              {filled && rupees(salary)}
            </div>
          </div>
        </div>
        <p className="mt-4 text-neutral-300">Before anyone asks for it, give every rupee a job: split it into your five jars.</p>
      </div>

      <button autoFocus onClick={onNext} className="mb-4 h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98]">
        Plan my month
      </button>
    </div>
  );
}
