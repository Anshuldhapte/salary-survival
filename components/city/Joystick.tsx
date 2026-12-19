"use client";
// A one-thumb joystick for phones. Put your thumb anywhere in the pad and drag:
// direction and distance from where you touched become a -1..1 walking input.

import { useRef, useState } from "react";

type Props = { onMove: (x: number, z: number) => void };

const REACH = 50; // pixels of drag for full speed

export default function Joystick({ onMove }: Props) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const scale = len > REACH ? REACH / len : 1; // keep the knob inside the ring
    setKnob({ x: dx * scale, y: dy * scale });
    onMove((dx * scale) / REACH, (dy * scale) / REACH);
  };
  const stop = () => {
    origin.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      aria-label="Walk: drag your thumb, or use W A S D or the arrow keys"
      className="flex h-36 w-36 touch-none select-none items-center justify-center rounded-full bg-black/25 ring-2 ring-white/60"
      onPointerDown={(e) => {
        origin.current = { x: e.clientX, y: e.clientY };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => origin.current && update(e.clientX - origin.current.x, e.clientY - origin.current.y)}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <div className="h-14 w-14 rounded-full bg-white/90 shadow-lg" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
