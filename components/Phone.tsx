"use client";
// The phone, before each payday (story idea 2): WhatsApp-style chats from Mom, Rohan,
// your landlord and others, plus the year's goal at the top. Code picks the messages
// (lib/story/chats.ts) from what really happened in your run.

import { useEffect, useMemo, useState } from "react";
import { chatsFor } from "@/lib/story/chats";
import { goalProgress, goalSaved } from "@/lib/engine/story";
import { SETTINGS } from "@/lib/engine/settings";
import type { GameState } from "@/lib/engine/types";
import { rupees } from "@/lib/format";
import { sfx } from "@/lib/sound";
import { speak } from "@/lib/voice";
import { useFocusNoScroll } from "@/lib/useFocusNoScroll";

// Each sender has their own colour, so you can tell who is texting at a glance.
const SENDER: Record<string, string> = {
  Mom: "text-pink-300",
  Rohan: "text-sky-300",
  "Venkatesh uncle": "text-amber-300",
  "Priya from HR": "text-lime-300",
  "Bharosa Bank": "text-cyan-300",
};

type Props = { state: GameState; reduceMotion: boolean; onNext: () => void };

const STEP_MS = 900; // a new message every 0.9 s, like someone typing

export default function Phone({ state, reduceMotion, onNext }: Props) {
  const messages = useMemo(() => chatsFor(state), [state]);
  const nextRef = useFocusNoScroll<HTMLButtonElement>();
  const [shown, setShown] = useState(reduceMotion ? messages.length : 1);

  // Messages arrive one by one, each with a ping; Mom's lines are read out loud.
  useEffect(() => {
    if (shown > messages.length) return;
    const m = messages[shown - 1];
    if (m) {
      sfx.ping();
      if (m.from === "Mom") speak(m.text, "Mom", true);
    }
    if (shown >= messages.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [shown, messages]);

  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-gradient-to-br from-fuchsia-600/80 via-violet-700/80 to-indigo-800/80 p-4 pt-6 text-white shadow-lg">
        <p className="text-sm opacity-80">Month {state.month} · your phone</p>
        <p className="mt-1 font-bold">
          Goal · bring Mom to the city for Diwali
        </p>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-white/30"
          role="progressbar"
          aria-valuenow={Math.round(goalProgress(state) * 100)}
        >
          <div
            className="h-full bg-lime-300 transition-all"
            style={{ width: `${goalProgress(state) * 100}%` }}
          />
        </div>
        <p className="mt-1 text-sm">
          {rupees(goalSaved(state))} of {rupees(SETTINGS.story.goalAmount)}{" "}
          saved (cash + emergency fund)
        </p>
      </div>

      <ul className="flex flex-1 flex-col gap-2 p-4" aria-live="polite">
        {messages.slice(0, shown).map((m, i) => (
          <li
            key={i}
            className="sms-in max-w-[85%] rounded-2xl rounded-tl-sm bg-neutral-800/90 p-3 text-neutral-100 shadow-sm ring-1 ring-white/5"
          >
            <p
              className={`text-xs font-bold ${SENDER[m.from] ?? "text-emerald-300"}`}
            >
              {m.from}
            </p>
            <p>{m.text}</p>
          </li>
        ))}
      </ul>

      <div className="p-4">
        <button
          ref={nextRef}
          onClick={onNext}
          className="h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950 active:scale-[0.98]"
        >
          Check my salary
        </button>
      </div>
    </div>
  );
}
