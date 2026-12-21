"use client";
// The Delivery rush screen: how to play, a 3-2-1 countdown, the ride (gigScene.ts) with
// a live timer and earnings, then the payout. The payout shown is the engine's own
// gigPayout, and Game.tsx applies it with applyGig, so the screen never decides money.

import { useEffect, useRef, useState } from "react";
import { SETTINGS } from "@/lib/engine/settings";
import { gigPayout, gigStars } from "@/lib/engine/gig";
import { recordRide } from "@/lib/save";
import { rupees } from "@/lib/format";
import { sfx } from "@/lib/sound";
import type { Ride } from "./gigScene";

type Props = {
  seed: number; // decides the road layout
  runsLeft: number;
  reduceMotion: boolean;
  onDone: (deliveries: number, coins: number) => void; // the ride counted: pay it
  onCancel: () => void; // backed out before riding
};

type Phase = "intro" | "countdown" | "riding" | "result";
const G = SETTINGS.gig;

export default function DeliveryRush({ seed, runsLeft, reduceMotion, onDone, onCancel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rideRef = useRef<Ride | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const [count, setCount] = useState(3);
  const [status, setStatus] = useState({ timeLeft: G.runSeconds as number, coins: 0, deliveries: 0, magnetLeft: 0 });
  const [best, setBest] = useState<{ previousBest: number | null; isNewBest: boolean } | null>(null);
  const [popup, setPopup] = useState<{ text: string; key: number; tone: "good" | "bad" | "info" } | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false); // the 3D ride has loaded; Start waits for it

  // Build the ride behind the intro card, so it's ready the moment you tap Start.
  useEffect(() => {
    let cancelled = false;
    import("./gigScene")
      .then(({ createRide }) => {
        if (cancelled || !canvasRef.current) return;
        rideRef.current = createRide(canvasRef.current, seed, reduceMotion, {
          onCoin: () => sfx.tick(),
          onDeliver: () => {
            sfx.coin();
            setPopup({ text: `Delivered +${rupees(G.perDelivery)}`, key: Math.random(), tone: "good" });
          },
          onCrash: () => {
            sfx.strike();
            // A short buzz on phones that support it (not with reduce motion on).
            if (!reduceMotion && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(150); // browsers block it before a real tap
            setPopup({ text: `Crash! −${G.crashSeconds}s`, key: Math.random(), tone: "bad" });
          },
          onMagnet: () => {
            sfx.ping();
            setPopup({ text: "Coin magnet!", key: Math.random(), tone: "info" });
          },
          onStreak: (n) => setPopup({ text: `${n} coins in a row!`, key: Math.random(), tone: "good" }),
          onCloseCall: () => setPopup({ text: "Close call!", key: Math.random(), tone: "info" }),
          onTick: setStatus,
          onEnd: (r) => {
            setStatus((s) => ({ ...s, ...r, timeLeft: 0 }));
            setBest(recordRide(gigPayout(r.deliveries, r.coins)));
            sfx.win();
            setPhase("result");
          },
        });
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      rideRef.current?.dispose();
      rideRef.current = null;
    };
  }, [seed, reduceMotion]);

  // 3, 2, 1, go.
  useEffect(() => {
    if (phase !== "countdown") return;
    sfx.tap();
    const t = setTimeout(() => {
      if (count > 1) return setCount(count - 1);
      rideRef.current?.start();
      setPhase("riding");
    }, 700);
    return () => clearTimeout(t);
  }, [phase, count]);

  // Popups fade on their own.
  useEffect(() => {
    if (!popup) return;
    const t = setTimeout(() => setPopup(null), 900);
    return () => clearTimeout(t);
  }, [popup]);

  const earned = gigPayout(status.deliveries, status.coins);
  const capped = status.deliveries * G.perDelivery + status.coins * G.perCoin > G.maxPerRun;

  return (
    <div className="relative flex flex-1 overflow-hidden bg-neutral-950">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-label="Delivery rush: a scooter ride down a busy road" />

      {/* Live HUD while riding */}
      {phase === "riding" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4 text-white">
          <div className="rounded-2xl bg-neutral-950/75 px-4 py-2 backdrop-blur">
            <p className="text-xs uppercase tracking-widest text-neutral-400">Time</p>
            <p className={`font-display text-3xl font-bold tabular-nums ${status.timeLeft < 10 ? "text-red-400" : ""}`}>{Math.ceil(status.timeLeft)}s</p>
          </div>
          <div className="rounded-2xl bg-neutral-950/75 px-4 py-2 text-right backdrop-blur">
            <p className="text-xs uppercase tracking-widest text-neutral-400">Earned</p>
            <p className="font-display text-3xl font-bold tabular-nums text-lime-300">{rupees(earned)}</p>
            <p className="text-xs text-neutral-300">
              {status.deliveries} {status.deliveries === 1 ? "drop" : "drops"} · {status.coins} coins
            </p>
            {status.magnetLeft > 0 && (
              <p className="mt-1 rounded-full bg-red-500/90 px-2 text-xs font-bold">Magnet {Math.ceil(status.magnetLeft)}s</p>
            )}
          </div>
        </div>
      )}
      {popup && (
        <p
          key={popup.key}
          className={`pointer-events-none absolute inset-x-0 top-1/3 text-center font-display text-2xl font-bold ${popup.tone === "bad" ? "text-red-400" : popup.tone === "info" ? "text-sky-300" : "text-lime-300"} drop-shadow-lg`}
        >
          {popup.text}
        </p>
      )}

      {/* How to play */}
      {phase === "intro" && (
        <div className="absolute inset-0 flex flex-col justify-end bg-black/50 p-4">
          <div className="rounded-3xl bg-neutral-950 p-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-400">Side hustle · Swiggo</p>
            <h2 className="mt-1 text-3xl font-bold">Delivery rush</h2>
            <p className="mt-2 text-neutral-300">
              {G.runSeconds} seconds of evening traffic. Ride through the orange gates to drop orders, grab ₹ coins, don&apos;t hit anything.
            </p>
            <ul className="mt-4 space-y-1 text-sm text-neutral-300">
              <li>
                <b className="text-white">Swipe left / right</b> to change lane (A, D or arrows)
              </li>
              <li>
                <b className="text-white">Swipe up or tap</b> to jump potholes and speed breakers (W or Space)
              </li>
              <li>
                Crash = <b className="text-red-400">−{G.crashSeconds}s</b>. Autos with a <b className="text-orange-400">blinking light</b> are about to cut in.
              </li>
              <li>
                Grab the <b className="text-red-400">red magnet</b> to pull in coins from every lane.
              </li>
            </ul>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <Stat label="Per drop" value={rupees(G.perDelivery)} />
              <Stat label="Per coin" value={rupees(G.perCoin)} />
              <Stat label="Max a ride" value={rupees(G.maxPerRun)} />
            </div>
            <p className="mt-3 text-sm text-neutral-400">
              Hustling after work is tiring: −{G.moodCost} mood a ride. Rides left this month: {runsLeft}.
            </p>
            <button
              autoFocus
              disabled={failed || !ready}
              onClick={() => {
                setCount(3);
                setPhase("countdown");
              }}
              className="mt-4 min-h-14 w-full rounded-2xl bg-orange-500 text-lg font-bold text-white disabled:opacity-40"
            >
              {failed ? "Can't load the ride on this phone" : ready ? "Start riding" : "Loading the ride…"}
            </button>
            <button onClick={onCancel} className="mt-2 min-h-12 w-full rounded-2xl text-neutral-300">
              Not now
            </button>
          </div>
        </div>
      )}

      {phase === "countdown" && count > 0 && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-8xl font-bold text-white drop-shadow-xl">{count}</p>
      )}

      {/* Payout */}
      {phase === "result" && (
        <div className="absolute inset-0 flex flex-col justify-end bg-black/60 p-4">
          <div className="rounded-3xl bg-neutral-950 p-5 text-white">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-orange-400">Shift over</p>
              <p className="text-2xl tracking-widest" aria-label={`${gigStars(earned)} of 3 stars`}>
                {[0, 1, 2].map((i) => (
                  <span key={i} className={i < gigStars(earned) ? "text-amber-300" : "text-neutral-700"}>
                    ★
                  </span>
                ))}
              </p>
            </div>
            <p className="mt-1 font-display text-5xl font-bold text-lime-300">+{rupees(earned)}</p>
            {best?.isNewBest && best.previousBest !== null && <p className="mt-1 font-bold text-amber-300">New best ride! (was {rupees(best.previousBest)})</p>}
            {best && !best.isNewBest && best.previousBest !== null && <p className="mt-1 text-sm text-neutral-400">Your best ride: {rupees(best.previousBest)}</p>}
            <p className="mt-2 text-neutral-300">
              {status.deliveries} {status.deliveries === 1 ? "order" : "orders"} delivered, {status.coins} {status.coins === 1 ? "coin" : "coins"} grabbed.
              {capped && " You hit the per-ride cap: the app only pays so much per shift."}
            </p>
            <p className="mt-1 text-sm text-neutral-400">Goes to cash in hand. Mood −{G.moodCost}.</p>
            <button autoFocus onClick={() => onDone(status.deliveries, status.coins)} className="mt-4 min-h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950">
              Collect and walk back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-neutral-900 p-2">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="font-display font-bold">{value}</p>
    </div>
  );
}
