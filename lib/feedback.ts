"use client";
// Game feel (game-feel skill): every event gets a tier, and each tier fires a bundle
// of sound + screen shake + flash together, so the whole game stays in proportion.
//
//   small  — card swipe, button tap: a sound only
//   medium — payday, month end: sound + a light shake
//   large  — a strike, game over: sound + strong shake + red flash
//
// Shake follows the "trauma" idea: hits ADD trauma (0–1), it decays over real time,
// and the screen moves by trauma² along smooth sine waves (never random jitter).
// It moves only the visual wrapper, never any game numbers.

import { useCallback, useEffect, useRef, useState } from "react";
import { sfx } from "./sound";

const DECAY = 1.6; // trauma lost per second
const MAX_OFFSET = 10; // pixels
const MAX_ROLL = 1.5; // degrees

export type FeedbackEvent = "tap" | "yes" | "no" | "payday" | "monthEnd" | "strike" | "win" | "lose";

const BUNDLES: Record<FeedbackEvent, { sound: () => void; trauma: number; flash: boolean }> = {
  tap: { sound: sfx.tap, trauma: 0, flash: false },
  yes: { sound: sfx.yes, trauma: 0, flash: false },
  no: { sound: sfx.no, trauma: 0, flash: false },
  payday: { sound: sfx.coin, trauma: 0.3, flash: false },
  monthEnd: { sound: sfx.coin, trauma: 0, flash: false },
  strike: { sound: sfx.strike, trauma: 0.9, flash: true },
  win: { sound: sfx.win, trauma: 0.3, flash: false },
  lose: { sound: sfx.lose, trauma: 0.7, flash: true },
};

type Ref<T> = { current: T };

/**
 * One animation frame of shake: decay trauma by real elapsed time, move the element by
 * trauma² along smooth sines, and keep going until trauma reaches 0 (then snap to rest).
 */
function shakeFrame(el: Ref<HTMLDivElement | null>, trauma: Ref<number>, frame: Ref<number | null>, last: number, t: number) {
  const dt = (t - last) / 1000;
  trauma.current = Math.max(0, trauma.current - DECAY * dt);
  const shake = trauma.current ** 2;
  const s = (t / 1000) * 30;
  if (el.current) {
    el.current.style.transform = shake > 0
      ? `translate(${MAX_OFFSET * shake * Math.sin(s * 1.7)}px, ${MAX_OFFSET * shake * Math.sin(s * 2.3)}px) rotate(${MAX_ROLL * shake * Math.sin(s * 1.1)}deg)`
      : ""; // back to exactly rest
  }
  frame.current = trauma.current > 0 ? requestAnimationFrame((next) => shakeFrame(el, trauma, frame, t, next)) : null;
}

/**
 * Returns a ref for the element to shake, a `feedback(event)` function, and whether
 * the red flash is showing. With reduceMotion on, there is no shake and the flash
 * becomes a slow tint.
 */
export function useFeedback(reduceMotion: boolean) {
  const target = useRef<HTMLDivElement>(null);
  const trauma = useRef(0);
  const frame = useRef<number | null>(null);
  const [flashKey, setFlashKey] = useState(0); // bump to replay the flash animation

  const feedback = useCallback(
    (event: FeedbackEvent) => {
      const b = BUNDLES[event];
      b.sound();
      if (b.flash) setFlashKey((k) => k + 1);
      if (b.trauma > 0 && !reduceMotion) {
        trauma.current = Math.min(1, trauma.current + b.trauma);
        if (frame.current === null) {
          const start = performance.now();
          frame.current = requestAnimationFrame((t) => shakeFrame(target, trauma, frame, start, t));
        }
      }
    },
    [reduceMotion],
  );

  // Stop the animation if the game unmounts mid-shake.
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  return { target, feedback, flashKey };
}
