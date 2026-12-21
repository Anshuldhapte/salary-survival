"use client";
// One swipe card with a countdown. Drag right = accept, drag left = decline.
// If the timer runs out, it counts as a decline (hesitating is saying no).
// The two buttons and the ← → arrow keys do the same as swiping, for anyone who can't drag.
//
// Feel: the card pops in, tilts while dragged, springs back if not dragged far enough,
// and flies off the screen when decided. The last 3 seconds tick.

import { useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/engine/types";
import { rupees } from "@/lib/format";
import { sfx } from "@/lib/sound";

type Props = {
  card: Card;
  seconds: number;
  reduceMotion: boolean;
  onDecide: (accepted: boolean, timedOut: boolean) => void;
};

const SWIPE_DISTANCE = 70; // pixels the card must travel to count as a swipe (short, for thumbs)
const FLICK_SPEED = 0.5; // px per ms: a quick flick counts even if it is short
const FLY_MS = 220; // how long the card takes to fly off

// Who's asking, shown like a contact in a chat app: initials, and their role.
const CONTACTS: Record<
  Card["character"],
  { initials: string; role: string; color: string }
> = {
  Rohan: { initials: "R", role: "Flatmate", color: "bg-sky-400" },
  Mom: { initials: "M", role: "Mom", color: "bg-pink-400" },
  "Venkatesh uncle": {
    initials: "V",
    role: "Landlord",
    color: "bg-amber-400",
  },
  "Priya from HR": {
    initials: "P",
    role: "HR, your office",
    color: "bg-violet-400",
  },
};

export default function SwipeCard({
  card,
  seconds,
  reduceMotion,
  onDecide,
}: Props) {
  const untimed = seconds <= 0; // Relaxed mode: no countdown, the card waits for a swipe
  const [timeLeft, setTimeLeft] = useState(untimed ? 1 : seconds);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false); // true while a finger is on the card
  const [exit, setExit] = useState<"left" | "right" | null>(null); // set once decided
  const dragStart = useRef<number | null>(null);
  const dragNow = useRef(0); // the live drag distance (state can lag a frame behind the finger)
  const lastMove = useRef({ x: 0, t: 0, speed: 0 }); // for flick speed
  const decided = useRef(false); // stops a swipe, a key and the timer all firing

  const decide = (accepted: boolean, timedOut = false) => {
    if (decided.current) return;
    decided.current = true;
    setExit(accepted ? "right" : "left");
    // Let the card fly off first, then tell the game.
    setTimeout(() => onDecide(accepted, timedOut), reduceMotion ? 0 : FLY_MS);
  };

  // Count down every 100 ms (stops once decided).
  useEffect(() => {
    if (exit || untimed) return;
    const t = setInterval(() => setTimeLeft((s) => Math.max(0, s - 0.1)), 100);
    return () => clearInterval(t);
  }, [exit, untimed]);

  // Tick on each of the last 3 whole seconds; decline at zero.
  const wholeSeconds = Math.ceil(timeLeft);
  useEffect(() => {
    if (!untimed && wholeSeconds <= 3 && wholeSeconds > 0 && !decided.current)
      sfx.tick();
  }, [wholeSeconds, untimed]);
  useEffect(() => {
    if (!untimed && timeLeft <= 0) decide(false, true);
  });

  // Arrow keys: ← decline, → accept.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return; // a key still held from walking in the city must not decide the card
      if (e.key === "ArrowRight") decide(true);
      if (e.key === "ArrowLeft") decide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Dragging: follow the finger, then decide on release.
  // Capture on the card itself (currentTarget), not the text under the finger, so the
  // drag keeps working when the thumb slides off the words.
  const onPointerDown = (e: React.PointerEvent) => {
    if (exit || !e.isPrimary) return;
    dragStart.current = e.clientX;
    dragNow.current = 0;
    lastMove.current = { x: e.clientX, t: e.timeStamp, speed: 0 };
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep getting moves when the thumb leaves the card
    } catch {} // the pointer already ended: nothing to follow
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    dragNow.current = e.clientX - dragStart.current;
    const dt = e.timeStamp - lastMove.current.t;
    if (dt > 0)
      lastMove.current = {
        x: e.clientX,
        t: e.timeStamp,
        speed: (e.clientX - lastMove.current.x) / dt,
      };
    setDragX(dragNow.current);
  };
  const onPointerUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    setDragging(false);
    const d = dragNow.current;
    const v = lastMove.current.speed;
    if (d > SWIPE_DISTANCE || (d > 20 && v > FLICK_SPEED)) decide(true);
    else if (d < -SWIPE_DISTANCE || (d < -20 && v < -FLICK_SPEED))
      decide(false);
    else setDragX(0); // not far enough: spring back
  };
  // The phone took the touch away (a system gesture, a call): spring back, decide nothing.
  const onPointerCancel = () => {
    dragStart.current = null;
    dragNow.current = 0;
    setDragging(false);
    setDragX(0);
  };

  // Where the card is drawn: following the finger, or flying off once decided.
  const x = exit === "right" ? 500 : exit === "left" ? -500 : dragX;
  const costText = (money: number) =>
    money === 0
      ? "Free"
      : money < 0
        ? `−${rupees(-money)}`
        : `+${rupees(money)}`;
  const urgent = !untimed && timeLeft < 3;

  return (
    <div className="flex flex-1 flex-col">
      {/* Timer bar: turns red AND shows a ⏰ in the last 3 seconds (not colour alone) */}
      {untimed ? (
        <p className="text-right text-sm text-neutral-400">
          Relaxed mode · no timer
        </p>
      ) : (
        <>
          <div
            className="h-2 overflow-hidden rounded-full bg-neutral-800"
            role="timer"
            aria-label={`${wholeSeconds} seconds left`}
          >
            <div
              className={`h-full ${urgent ? "bg-red-500" : "bg-lime-300"}`}
              style={{ width: `${(timeLeft / seconds) * 100}%` }}
            />
          </div>
          <p
            className={`mt-1 text-right font-mono text-sm ${urgent ? "font-bold text-red-400" : "text-neutral-400"}`}
          >
            {urgent && "⏰ "}
            {wholeSeconds}s
          </p>
        </>
      )}

      {/* The card itself */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()} // a long press must not open the phone's menu
        className={`${reduceMotion ? "" : "card-in"} mt-2 flex flex-1 cursor-grab touch-none select-none flex-col justify-center rounded-3xl bg-neutral-900 p-6 shadow-lg [@media(max-height:500px)]:p-3`}
        style={{
          transform: `translate3d(${x}px, 0, 0) rotate(${x / 20}deg)`,
          willChange: "transform",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          opacity: exit ? 0 : 1,
          // Spring back with a slight overshoot; fly off with ease-in.
          transition: dragging
            ? "none"
            : exit
              ? `transform ${FLY_MS}ms ease-in, opacity ${FLY_MS}ms ease-in`
              : "transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className={`flex h-11 w-11 items-center justify-center rounded-full font-bold text-neutral-950 ${CONTACTS[card.character].color}`}
          >
            {CONTACTS[card.character].initials}
          </span>
          <span>
            <span className="block font-bold">{card.character}</span>
            <span className="block text-sm text-neutral-400">
              {CONTACTS[card.character].role}
            </span>
          </span>
        </div>
        {/* Phones held sideways are short: smaller text keeps the buttons on screen. */}
        <p className="mt-2 text-2xl font-bold leading-snug [@media(max-height:500px)]:text-lg">{card.text}</p>

        {/* Hints that appear while dragging (icon + colour + words) */}
        <p
          aria-hidden={Math.abs(dragX) <= 30}
          className={`mt-6 text-center font-bold [@media(max-height:500px)]:mt-1 ${dragX > 30 ? "text-lime-300" : dragX < -30 ? "text-red-400" : "text-transparent"}`}
        >
          {dragX > 30
            ? `✓ ${card.accept.label}`
            : dragX < -30
              ? `✗ ${card.decline.label}`
              : "."}
        </p>
      </div>

      {/* Buttons: same as swiping */}
      <div className="mt-4 grid grid-cols-2 gap-3 [@media(max-height:500px)]:mt-2">
        <button
          onClick={() => decide(false)}
          className="min-h-14 rounded-2xl bg-neutral-900 p-2 font-bold ring-2 ring-neutral-700 active:scale-[0.98]"
        >
          ← {card.decline.label}
          <span className="block text-sm font-normal text-neutral-400">
            {costText(card.decline.money)}
          </span>
        </button>
        <button
          onClick={() => decide(true)}
          className="min-h-14 rounded-2xl bg-lime-300 p-2 font-bold text-neutral-950 active:scale-[0.98]"
        >
          {card.accept.label} →
          <span className="block text-sm font-semibold text-neutral-700">
            {card.accept.saves ? `${rupees(-card.accept.money)} to savings` : costText(card.accept.money)}
          </span>
        </button>
      </div>
    </div>
  );
}
