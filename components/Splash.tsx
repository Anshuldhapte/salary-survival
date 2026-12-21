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
      {/* Twinkling sparkles in the background, purely decorative */}
      {[
        ["left-[12%] top-[16%]", "#bef264", 22, "0s"],
        ["right-[12%] top-[24%]", "#f9a8d4", 16, "0.7s"],
        ["left-[16%] bottom-[24%]", "#fde68a", 18, "1.2s"],
        ["right-[18%] bottom-[30%]", "#a5f3fc", 24, "0.4s"],
        ["left-[44%] top-[8%]", "#fff", 12, "1.6s"],
      ].map(([pos, color, size, delay]) => (
        <svg key={pos as string} aria-hidden viewBox="0 0 24 24" width={size as number} height={size as number} className={`float-coin ${pos}`} style={{ animationDelay: delay as string }}>
          <path d="M12 0l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill={color as string} />
        </svg>
      ))}

      <h1 className="sr-only">Salary Survival</h1>
      <div className="logo-pop">
        <Logo width={300} className="drop-shadow-[0_16px_30px_rgba(10,4,40,0.6)]" />
      </div>
      <p className="title-rise mt-4 text-base font-semibold text-neutral-200 [animation-delay:0.15s]">Your first year of salary. Don&apos;t go broke.</p>

      <div className="mt-10 h-2 w-48 overflow-hidden rounded-full bg-white/15" aria-hidden>
        <div className="splash-bar h-full rounded-full bg-gradient-to-r from-pink-400 via-amber-300 to-lime-300" />
      </div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.3em] text-neutral-300">Tap to start</p>
    </button>
  );
}
