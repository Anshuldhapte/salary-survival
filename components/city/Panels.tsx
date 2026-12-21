"use client";
// Pop-up panels in the city: the ATM and mall window (information only), the chai stall's
// Ask a CA tip, and the stranger at the bus stop who wants your OTP.
// None of these change money themselves; the scam reports the choice to Game.tsx,
// and the engine (applyScam) decides what it costs.

import { useEffect, useState } from "react";
import { SETTINGS } from "@/lib/engine/settings";
import type { GameState } from "@/lib/engine/types";
import { rupees } from "@/lib/format";
import { tipFor } from "@/lib/story/tips";
import { speak } from "@/lib/voice";
import { sfx } from "@/lib/sound";

const box = "absolute inset-x-4 top-1/4 rounded-2xl bg-neutral-900 p-5 shadow-xl";
const closeBtn = "mt-4 min-h-12 w-full rounded-xl bg-lime-300 font-bold text-neutral-950";

/**
 * The Bharosa Bank ATM (your balances) or the ShopKart sale: one impulse buy a month,
 * a real choice. The engine (applyShop) decides what it costs.
 */
type InfoProps = { kind: "atm" | "mall"; state: GameState; shopped: boolean; onBuy: () => void; onClose: () => void };
export function InfoPanel({ kind, state, shopped, onBuy, onClose }: InfoProps) {
  const cost = SETTINGS.story.shopCost;
  const rows: [string, number][] = [
    ["Cash in hand", state.cash],
    ["Wants left this month", state.wantsLeft],
    ["Emergency fund", state.emergencyFund],
    ["Invested (SIP)", state.investments],
    ["Card debt", state.debt],
  ];
  return (
    <div className={box}>
      {kind === "atm" ? (
        <>
          <p className="text-sm font-semibold uppercase tracking-wide text-sky-300">Bharosa Bank · ATM</p>
          <dl className="mt-3 space-y-1">
            {rows.map(([name, value]) => (
              <div key={name} className="flex justify-between">
                <dt>{name}</dt>
                <dd className={`font-bold ${name === "Card debt" && value > 0 ? "text-red-400" : ""}`}>{rupees(value)}</dd>
              </div>
            ))}
          </dl>
          {state.debt > 0 && (
            <p className="mt-3 text-sm text-red-400">
              Debt grows {Math.round(SETTINGS.debtInterestRate * 100)}% every month you don&apos;t clear it.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm font-semibold uppercase tracking-wide text-fuchsia-300">ShopKart Mall</p>
          <p className="mt-2 text-2xl font-bold">MEGA SALE · up to 70% off*</p>
          <p className="mt-1 text-sm text-neutral-400">*on things you didn&apos;t plan to buy.</p>
          <p className="mt-3">
            Wants left: <b>{rupees(state.wantsLeft)}</b>
          </p>
          {!shopped && cost > state.wantsLeft && (
            <p className="mt-1 text-sm text-red-400">That&apos;s more than your fun money. The rest comes out of savings.</p>
          )}
          {shopped && <p className="mt-1 text-sm text-neutral-400">You already grabbed a deal this month.</p>}
        </>
      )}
      {kind === "mall" && !shopped ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onBuy} className="min-h-12 rounded-xl bg-fuchsia-400 p-2 font-bold text-neutral-950">
            Grab a deal · {rupees(cost)}
          </button>
          <button autoFocus onClick={onClose} className="min-h-12 rounded-xl bg-lime-300 p-2 font-bold text-neutral-950">
            Walk away
          </button>
        </div>
      ) : (
        <button autoFocus onClick={onClose} className={closeBtn}>
          Close
        </button>
      )}
    </div>
  );
}

/** Raju at the chai stall: one money tip for your weakest habit, with where it comes from. */
export function ChaiPanel({ state, onClose }: { state: GameState; onClose: () => void }) {
  const [nth, setNth] = useState(0);
  const tip = tipFor(state, nth);
  useEffect(() => speak(tip.text, "Raju"), [tip.text]);

  return (
    // Pinned to the bottom with a fixed-height tip area, so the buttons stay in the same
    // place when a longer or shorter tip appears (testers' first taps were missing).
    <div className="absolute inset-x-4 bottom-6 rounded-2xl bg-neutral-900 p-5 shadow-xl">
      <p className="text-sm font-semibold uppercase tracking-wide text-amber-300">Raju&apos;s chai · Ask a CA</p>
      <p className="mt-2 h-40 overflow-y-auto text-lg font-semibold">&ldquo;{tip.text}&rdquo;</p>
      <a href={tip.url} target="_blank" rel="noreferrer" className="mt-3 inline-block rounded-full bg-amber-300/10 px-3 py-1 text-sm font-semibold text-amber-200 underline">
        Source: {tip.source}
      </a>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={() => setNth(nth + 1)} className="min-h-12 rounded-xl bg-neutral-900 font-bold ring-2 ring-neutral-700">
          Another tip
        </button>
        <button autoFocus onClick={onClose} className="min-h-12 rounded-xl bg-lime-300 font-bold text-neutral-950">
          Thanks, Raju
        </button>
      </div>
    </div>
  );
}

const STRANGER_LINE = "Sir, your Bharosa KYC is expiring today! Just tell me the OTP you got.";

/**
 * The bus-stop scam (story idea 3). A fake OTP arrives on screen and a stranger asks for it.
 * There is no timer: testers found that waiting it out felt like a free pass with no lesson.
 * You must choose, and either way you then see why it was (or wasn't) a scam.
 */
export function ScamPanel({ onDecide }: { onDecide: (saidOtp: boolean) => void }) {
  // A made-up 6-digit OTP, generated on screen (never a real one).
  const [otp] = useState(() => String(Math.floor(100000 + Math.random() * 900000)));
  const [choice, setChoice] = useState<boolean | null>(null); // what you did, once chosen

  useEffect(() => {
    sfx.ping();
    speak(STRANGER_LINE, "Stranger");
  }, []);

  if (choice !== null)
    return (
      <div className="absolute inset-x-4 top-24 rounded-2xl bg-neutral-900 p-5 shadow-xl">
        <p className={`text-2xl font-black ${choice ? "text-red-400" : "text-lime-300"}`}>{choice ? "Scammed. Strike." : "Good call."}</p>
        <p className="mt-2 text-lg">
          {choice
            ? `He used the OTP to take ${rupees(SETTINGS.story.scamLoss)}. `
            : "That was a scam. "}
          No real bank ever asks for an OTP. In real life, report fraud on <b>{SETTINGS.coach.helpline}</b>.
        </p>
        <button autoFocus onClick={() => onDecide(choice)} className={closeBtn}>
          Got it
        </button>
      </div>
    );

  return (
    <div className="absolute inset-x-4 top-24 rounded-2xl bg-neutral-900 p-5 shadow-xl">
      <p className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Stranger at the bus stop</p>
      <p className="mt-2 text-lg font-semibold">&ldquo;{STRANGER_LINE}&rdquo;</p>
      <div className="mt-3 rounded-xl bg-neutral-800 p-3">
        <p className="text-xs font-semibold text-neutral-400">BHRSBK · now</p>
        <p>
          <b>{otp}</b> is your OTP for KYC update. <b className="text-red-300">Never share it with anyone.</b> — Bharosa Bank
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={() => setChoice(true)} className="min-h-12 rounded-xl bg-neutral-900 p-2 font-bold ring-2 ring-neutral-700">
          Read out {otp}
        </button>
        <button onClick={() => setChoice(false)} className="min-h-12 rounded-xl bg-lime-300 p-2 font-bold text-neutral-950">
          Hang up · call {SETTINGS.coach.helpline}
        </button>
      </div>
    </div>
  );
}
