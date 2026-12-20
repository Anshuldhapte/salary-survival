"use client";
// A one-thumb joystick for phones. Put your thumb anywhere in the bottom area and drag:
// the stick appears under your thumb, and direction and distance become a -1..1 walking input.
// A floating stick is easier than a fixed one: you never have to find the ring first.

import { useRef, useState } from "react";

type Props = { onMove: (x: number, z: number) => void };

const REACH = 45; // pixels of drag for full speed
const DEAD = 6; // pixels of wobble ignored, so a resting thumb doesn't drift

export default function Joystick({ onMove }: Props) {
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [base, setBase] = useState<{ x: number; y: number } | null>(null); // where the thumb landed, in the pad
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const scale = len > REACH ? REACH / len : 1; // keep the knob inside the ring
    setKnob({ x: dx * scale, y: dy * scale });
    if (len < DEAD) return onMove(0, 0);
    // Ease the first part of the range, so small moves give fine control.
    const strength = Math.min(1, (len - DEAD) / (REACH - DEAD));
    const curved = strength * strength * (3 - 2 * strength);
    onMove((dx / len) * curved, (dy / len) * curved);
  };
  const stop = () => {
    origin.current = null;
    setBase(null);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      aria-label="Walk: drag your thumb, or use W A S D or the arrow keys"
      className="relative h-44 w-full touch-none select-none"
      style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (origin.current) return; // one thumb only
        const box = e.currentTarget.getBoundingClientRect();
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        setBase({ x: e.clientX - box.left, y: e.clientY - box.top });
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {} // the pointer already ended
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (o && e.pointerId === o.id) update(e.clientX - o.x, e.clientY - o.y);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      {/* Resting hint in the middle; the live stick sits wherever the thumb landed. */}
      <div
        className="pointer-events-none absolute flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/25 ring-2 ring-white/60 transition-opacity"
        style={{ left: base ? base.x : "50%", top: base ? base.y : "50%", opacity: base ? 1 : 0.7 }}
      >
        <div className="h-12 w-12 rounded-full bg-white/90 shadow-lg" style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }} />
      </div>
    </div>
  );
}
