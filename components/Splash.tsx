"use client";

// The opening screen: logo, name and a short loading bar, shown each time the game opens.
// It moves on by itself after a moment (or on a tap), so it never blocks a player.

import { useEffect } from "react";
import Logo from "./Logo";

const SPLASH_MS = 2200; // long enough to read the name, short enough not to annoy

export default function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, SPLASH_MS);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <button
      onClick={onDone}
      aria-label="Salary Survival. Tap to start."
      className="splash relative flex flex-1 flex-col items-center justify-center overflow-hidden p-8 text-center"
    >
      {/* Floating coins in the background, purely decorative */}
      <span aria-hidden className="float-coin left-[12%] top-[18%] text-4xl">🪙</span>
      <span aria-hidden className="float-coin right-[14%] top-[30%] text-3xl [animation-delay:0.6s]">💸</span>
      <span aria-hidden className="float-coin bottom-[22%] left-[18%] text-3xl [animation-delay:1.1s]">🪔</span>
      <span aria-hidden className="float-coin bottom-[30%] right-[16%] text-4xl [animation-delay:0.3s]">📱</span>

      <div className="logo-pop">
        <Logo size={128} className="drop-shadow-[0_12px_30px_rgba(251,191,36,0.45)]" />
      </div>
      <h1 className="title-rise mt-6 text-5xl font-black leading-[0.95]">
        <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-orange-400 bg-clip-text text-transparent">Salary</span>
        <br />
        <span className="bg-gradient-to-r from-lime-200 to-emerald-300 bg-clip-text text-transparent">Survival</span>
      </h1>
      <p className="title-rise mt-4 text-base font-semibold text-neutral-200 [animation-delay:0.15s]">Your first year of salary. Don&apos;t go broke.</p>

      <div className="mt-10 h-2 w-48 overflow-hidden rounded-full bg-white/15" aria-hidden>
        <div className="splash-bar h-full rounded-full bg-gradient-to-r from-pink-400 via-amber-300 to-lime-300" />
      </div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.3em] text-neutral-300">Tap to start</p>
    </button>
  );
}
