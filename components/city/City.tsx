"use client";
// The month, played in a small 3D city. This month's cards become people you walk up to:
// Rohan waits at the café, Priya at the office, Venkatesh uncle at home, and Mom phones.
// Meeting someone opens their card (the same timed SwipeCard as before).
// When everyone is met, walk home to end the month.
//
// Story touches: people mention what you did last time (memory lines) and speak out loud,
// Raju at the chai stall gives tips, a stranger at the bus stop tries an OTP scam in one
// month, the day runs from morning to evening as you go, and low happiness brings rain.
//
// The 3D part (cityScene.ts) only draws and moves; every money rule still runs in
// lib/engine through Game.tsx. If the phone can't do 3D (no WebGL), the cards are
// simply shown one after another, so the game still works.

import { useEffect, useRef, useState } from "react";
import SwipeCard from "../SwipeCard";
import Joystick from "./Joystick";
import type { CityScene, Target } from "./cityScene";
import type { View } from "./camera";
import type { ModelName } from "./models";
import type { Card, GameState } from "@/lib/engine/types";
import { SETTINGS } from "@/lib/engine/settings";
import { BUS_STOP, CHAI_STALL, CHARACTER_PLACE, SWIGGO_HUB, placeById } from "@/lib/city/world";
import { rupees } from "@/lib/format";
import { moveWithCollisions } from "@/lib/city/move";

/**
 * Where the n-th person at a building stands: the door, then beside it. Spots inside
 * something solid (a tree, a bench) are skipped, so nobody stands where you can't reach.
 */
function freeSpot(x: number, z: number, n: number) {
  const tries = [0, 2.6, -2.6, 5.2, -5.2].flatMap((dx) => [{ x: x + dx, z }, { x: x + dx, z: z + 2 }, { x: x + dx, z: z - 2 }]);
  const free = tries.filter((p) => {
    const q = moveWithCollisions(p.x, p.z, 0, 0);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.01;
  });
  return free[n] ?? free[free.length - 1] ?? { x, z };
}
import { setRain, sfx, startAmbience, stopAmbience } from "@/lib/sound";
import { startMusic, stopMusic } from "@/lib/music";
import { speak, stopSpeaking } from "@/lib/voice";
import { memoryLine, wearing } from "@/lib/story/memory";
import { ChaiPanel, InfoPanel, ScamPanel } from "./Panels";

type Props = {
  state: GameState;
  cards: Card[]; // this month's cards
  allCards: Card[]; // every card, to look up past decisions
  doneIds: string[]; // cards already decided this month
  seconds: number; // time to decide on one card
  reduceMotion: boolean;
  onDecide: (card: Card, accepted: boolean, timedOut: boolean) => void;
  onScam: (saidOtp: boolean) => void;
  onShop: () => void; // bought something at the ShopKart sale
  onGoHome: () => void; // ends the month
  gigRunsLeft: number; // Delivery rush rides left this month
  onGig: () => void; // opens a Delivery rush ride
  spawn?: { x: number; z: number }; // where you appear (after a ride: by the Swiggo hub)
};

// Shirt colour for each person, so they're easy to tell apart.
const SHIRTS: Record<Card["character"], number> = {
  Rohan: 0x3b82f6,
  "Priya from HR": 0x9333ea,
  "Venkatesh uncle": 0x78716c,
  Mom: 0xec4899,
};

// Which animated model plays each person.
const MODEL: Record<Card["character"], ModelName> = {
  Rohan: "man_hoodie",
  "Priya from HR": "woman_suit",
  "Venkatesh uncle": "man_worker",
  Mom: "woman_casual",
};

const HOME_TARGET = "home";
const GIG_TARGET = "gig";
// The view the player last picked. Kept outside React so it survives from month to month.
let lastView: View = "third";
const VIEWS: View[] = ["third", "first", "map"];
const VIEW_NAMES: Record<View, string> = { third: "3rd person", first: "1st person", map: "Map" };
const VIEW_SHORT: Record<View, string> = { third: "3rd", first: "1st", map: "Map" };

// Places that open a panel but aren't this month's cards.
type Info = "atm" | "mall" | "chai" | "scam";

export default function City({ state, cards, allCards, doneIds, seconds, reduceMotion, onDecide, onScam, onShop, onGoHome, gigRunsLeft, onGig, spawn }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const [failed, setFailed] = useState(false); // true if 3D isn't available
  const [openId, setOpenId] = useState<string | null>(null); // the card being decided
  const [ringing, setRinging] = useState(false); // Mom is calling
  const [sceneReady, setSceneReady] = useState(false); // the 3D city has been built
  const [info, setInfo] = useState<Info | null>(null); // the ATM or mall panel, if open
  const busy = openId !== null || info !== null; // something is on screen: stop walking
  const [view, setView] = useState<View>(lastView);
  const [tasksOpen, setTasksOpen] = useState(false); // the full task list, opened from the bar
  // The how-to hint shows for the first few seconds of month 1 only, then gets out of the way.
  const [showHint, setShowHint] = useState(state.month === 1);
  useEffect(() => {
    if (!showHint) return;
    const t = setTimeout(() => setShowHint(false), 7000);
    return () => clearTimeout(t);
  }, [showHint]);
  const [gigOffer, setGigOffer] = useState(false); // "Do a ride?" banner near the Swiggo hub
  // After "Not now" (or the offer fading), the hub stays quiet until you tap its goal yourself.
  const [gigSnoozed, setGigSnoozed] = useState(false);
  // The offer fades by itself after a few seconds, so walking past never blocks you.
  useEffect(() => {
    if (!gigOffer) return;
    const t = setTimeout(() => {
      setGigOffer(false);
      setGigSnoozed(true);
    }, 6000);
    return () => clearTimeout(t);
  }, [gigOffer]);
  const goTowards = (id: string) => {
    if (id === GIG_TARGET) setGigSnoozed(false); // you asked for it: offer the ride when you arrive
    walkTo(id);
  };
  /** Tap a goal in the list: walk there by yourself (play-testers spent too long walking). */
  const walkTo = (id: string) => {
    sfx.tap();
    sceneRef.current?.walkToTarget(id);
  };

  const remaining = cards.filter((c) => !doneIds.includes(c.id));
  // One month has the bus-stop scam: you must pass the stranger before going home.
  const scamMonth = state.month === SETTINGS.story.scamMonth;
  const scamDone = !scamMonth || doneIds.includes(SETTINGS.story.scamId);
  const allDone = remaining.length === 0 && scamDone;
  const encounters = cards.length + (scamMonth ? 1 : 0);
  const dayProgress = (encounters - remaining.length - (scamDone ? 0 : 1)) / Math.max(1, encounters); // 0 morning … 1 evening
  const momCard = remaining.find((c) => CHARACTER_PLACE[c.character] === null);
  const openCard = cards.find((c) => c.id === openId) ?? null;

  // What happens when the player walks up to a target. Kept in a ref so the
  // scene (made once) always calls the latest version.
  const reachRef = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    reachRef.current = (id: string) => {
      if (id === HOME_TARGET) return onGoHome();
      // The hub only offers a ride; it never pulls you in, so walking past it is safe.
      if (id === GIG_TARGET) return gigSnoozed ? undefined : setGigOffer(true);
      sfx.tap();
      if (id === "atm" || id === "mall" || id === "chai" || id === "scam") setInfo(id);
      else setOpenId(id);
    };
  });

  // Build the 3D city once. three.js is loaded only now, so the first screens stay light.
  useEffect(() => {
    let cancelled = false;
    import("./cityScene")
      .then(({ createCityScene }) => {
        if (cancelled || !canvasRef.current) return;
        sceneRef.current = createCityScene(canvasRef.current, {
          reduceMotion,
          onReach: (id) => reachRef.current(id),
          onStep: () => sfx.step(),
          wearing: wearing(state.history, allCards),
          spawn,
        });
        sceneRef.current.setView(lastView);
        setSceneReady(true);
      })
      .catch(() => setFailed(true));
    startAmbience(); // traffic hum, birds, the odd horn
    startMusic(); // a quiet lo-fi loop under it
    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
      stopAmbience();
      stopMusic();
      stopSpeaking();
    };
    // Built once per month: the history (what you wear) can't change mid-month.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  // The sky follows your day and your mood: morning to evening as you meet people,
  // and grey skies with rain when happiness drops low.
  const rainy = state.happiness < SETTINGS.lowHappiness;
  useEffect(() => {
    sceneRef.current?.setDay(dayProgress, rainy);
    setRain(rainy);
  }, [dayProgress, rainy, sceneReady]);

  // Tell the scene who is waiting where. Two people at one building stand side by side.
  useEffect(() => {
    if (!sceneReady || !sceneRef.current) return;
    const targets: Target[] = [];
    const usedPlaces: Record<string, number> = {};
    for (const c of remaining) {
      const placeId = CHARACTER_PLACE[c.character];
      if (!placeId) continue; // Mom phones instead
      const door = placeById(placeId).door;
      const n = (usedPlaces[placeId] = (usedPlaces[placeId] ?? -1) + 1);
      const spot = freeSpot(door.x, door.z, n);
      targets.push({ id: c.id, x: spot.x, z: spot.z, label: c.character, kind: "person", color: SHIRTS[c.character], model: MODEL[c.character] });
    }
    const bank = placeById("bank").door;
    const mall = placeById("mall").door;
    targets.push({ id: "atm", x: bank.x, z: bank.z, label: "ATM", kind: "info", color: 0 });
    targets.push({ id: "mall", x: mall.x, z: mall.z, label: "ShopKart sale", kind: "info", color: 0 });
    targets.push({ id: "chai", x: CHAI_STALL.x, z: CHAI_STALL.z, label: "Raju · chai & tips", kind: "info", color: 0 });
    if (gigRunsLeft > 0)
      targets.push({ id: GIG_TARGET, x: SWIGGO_HUB.x, z: SWIGGO_HUB.z, label: `Swiggo · ride & earn (${gigRunsLeft})`, kind: "gig", color: 0xf97316, model: "woman_punk" });
    if (!scamDone) targets.push({ id: "scam", x: BUS_STOP.x, z: BUS_STOP.z, label: "Stranger", kind: "person", color: 0x111827, model: "man_business" });
    if (allDone) {
      const door = placeById("home").door;
      targets.push({ id: HOME_TARGET, x: door.x, z: door.z, label: "Go home · end month", kind: "home", color: 0 });
    }
    sceneRef.current.setTargets(targets);
  });

  // Pause walking while a card or a call is on screen.
  useEffect(() => sceneRef.current?.setPaused(busy), [busy, sceneReady]);

  // Mom calls a few seconds after you step out (and again if she has a second card).
  useEffect(() => {
    if (!momCard || ringing || busy) return;
    const t = setTimeout(() => setRinging(true), SETTINGS.city.phoneRingSeconds * 1000);
    return () => clearTimeout(t);
  }, [momCard, ringing, busy]);
  // The phone keeps ringing until you answer.
  useEffect(() => {
    if (!ringing) return;
    sfx.ring();
    const t = setInterval(() => sfx.ring(), 1500);
    return () => clearInterval(t);
  }, [ringing]);

  // When a card opens, the person speaks: first what they remember, then their line.
  const memory = openCard ? memoryLine(openCard.character, state.history, allCards) : null;
  useEffect(() => {
    if (!openCard) return;
    speak(memory ? `${memory} ${openCard.text}` : openCard.text, openCard.character);
  }, [openCard, memory]);

  // Switch camera: 3rd person → 1st person → map → 3rd person. The V key does the same.
  const nextView = () => {
    const v = VIEWS[(VIEWS.indexOf(lastView) + 1) % VIEWS.length];
    lastView = v;
    setView(v);
    sceneRef.current?.setView(v);
  };
  const nextViewRef = useRef(nextView);
  useEffect(() => {
    nextViewRef.current = nextView;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "v" && !e.repeat) nextViewRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const decide = (card: Card, accepted: boolean, timedOut: boolean) => {
    stopSpeaking();
    setOpenId(null);
    onDecide(card, accepted, timedOut);
  };
  const decideScam = (saidOtp: boolean) => {
    stopSpeaking();
    setInfo(null);
    onScam(saidOtp);
  };

  // ---- This month's tasks, in order. The bar shows the first one not yet done. ----
  type Goal = { key: string; label: string; done: boolean; go?: string; tone: string }; // go = target id to walk to
  const goals: Goal[] = [
    ...cards.map((c) => {
      const placeId = CHARACTER_PLACE[c.character];
      return {
        key: c.id,
        label: `${c.character} ${placeId ? `at ${placeById(placeId).label.split(" · ")[0]}` : "will call you"}`,
        done: doneIds.includes(c.id),
        go: placeId ? c.id : undefined, // Mom phones: nowhere to walk
        tone: "text-white",
      };
    }),
    ...(scamMonth ? [{ key: "scam", label: "Someone is waving at the bus stop", done: scamDone, go: "scam", tone: "text-white" }] : []),
    ...(allDone ? [{ key: "home", label: "Walk home to end the month", done: false, go: HOME_TARGET, tone: "text-lime-300" }] : []),
    ...(gigRunsLeft > 0
      ? [{
          key: "gig",
          label: `Side hustle: Swiggo, ${gigRunsLeft} ${gigRunsLeft === 1 ? "ride" : "rides"}`,
          done: false,
          go: GIG_TARGET,
          tone: "text-orange-300",
        }]
      : []),
  ];
  const required = goals.filter((g) => g.key !== "gig");
  const doneCount = required.filter((g) => g.done).length;
  // Next: the first task you can walk to; if only Mom's call is left, say so.
  const next = required.find((g) => !g.done && g.go) ?? required.find((g) => !g.done) ?? null;

  // ---- No 3D: show the cards one after another, like the old Month screen ----
  if (failed) {
    const next = remaining[0];
    return (
      <div className="relative flex flex-1 flex-col p-6">
        <Hud state={state} />
        {next ? (
          <SwipeCard key={next.id} card={next} seconds={seconds} reduceMotion={reduceMotion} onDecide={(a, t) => decide(next, a, t)} />
        ) : !scamDone ? (
          // No 3D: the stranger still comes, so the scam lesson is never skipped.
          <ScamPanel onDecide={decideScam} />
        ) : (
          <button onClick={onGoHome} className="mt-auto min-h-14 rounded-2xl bg-neutral-900 p-3 font-bold text-white">
            End the month
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 overflow-hidden">
      <canvas
        ref={canvasRef}
        // touch-none: a finger drag on the city turns the camera, instead of the phone scrolling or zooming the page
        className="absolute inset-0 h-full w-full touch-none select-none"
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="A small city you can walk around" />

      {/* Top: a slim bar (money, mood, camera), then ONE line with the next thing to do.
          The full task list opens on tap, so the city stays visible (testers said the old
          list covered half the phone screen). */}
      <div className="pointer-events-none absolute inset-x-0 top-0 space-y-1.5 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <div className="flex-1 rounded-xl bg-neutral-950/70 px-3 py-2 text-white shadow backdrop-blur">
            <Hud state={state} />
          </div>
          <button
            onClick={nextView}
            aria-label={`Camera: ${VIEW_NAMES[view]}. Tap to switch (V key).`}
            className="pointer-events-auto flex h-11 min-w-11 items-center justify-center rounded-xl bg-neutral-950/70 px-2.5 text-xs font-bold text-white shadow backdrop-blur"
          >
            {VIEW_SHORT[view]}
          </button>
        </div>

        {/* Hidden while a card or panel is open, so a stray tap can't walk you off mid-decision. */}
        <div className={`pointer-events-auto rounded-xl bg-neutral-950/70 text-white shadow backdrop-blur ${busy || gigOffer ? "hidden" : ""}`}>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTasksOpen(!tasksOpen)}
              aria-expanded={tasksOpen}
              aria-label={`Tasks: ${doneCount} of ${required.length} done. ${tasksOpen ? "Hide" : "Show"} the list.`}
              className="flex h-11 shrink-0 items-center gap-1 rounded-l-xl pl-3 pr-2 text-xs font-bold text-neutral-300"
            >
              {doneCount}/{required.length}
              <span aria-hidden className={`transition-transform ${tasksOpen ? "rotate-180" : ""}`}>▾</span>
            </button>
            {next ? (
              next.go ? (
                <button onClick={() => { setTasksOpen(false); goTowards(next.go!); }} className={`flex h-11 min-w-0 flex-1 items-center justify-between gap-2 pr-3 text-left text-sm font-semibold ${next.tone}`}>
                  <span className="truncate">{next.label}</span>
                  <span className="shrink-0 rounded-full bg-lime-300 px-2.5 py-1 text-xs font-black text-neutral-950">Go ›</span>
                </button>
              ) : (
                <span className={`flex h-11 min-w-0 flex-1 items-center truncate pr-3 text-sm font-semibold ${next.tone}`}>{next.label}</span>
              )
            ) : null}
          </div>
          {tasksOpen && (
            <ul className="border-t border-white/10 px-1 pb-1 text-sm">
              {goals.map((g) => (
                <li key={g.key}>
                  {g.done || !g.go ? (
                    <span className={`flex min-h-10 items-center px-2 ${g.done ? "text-neutral-500 line-through" : g.tone}`}>
                      {g.done ? "✓" : "○"} {g.label}
                    </span>
                  ) : (
                    <button
                      onClick={() => {
                        setTasksOpen(false);
                        goTowards(g.go!);
                      }}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left font-semibold active:bg-white/10 ${g.tone}`}
                    >
                      <span>○ {g.label}</span>
                      <span aria-hidden className="text-xs font-bold text-lime-300">Go ›</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {showHint && (
          <p className="w-fit rounded-full bg-black/45 px-3 py-1 text-xs text-white">Tap Go to walk there · drag to look around</p>
        )}
      </div>

      {/* Mom's call */}
      {ringing && momCard && !busy && (
        <div className="absolute inset-x-4 top-1/3 rounded-2xl bg-neutral-900 p-4 text-white shadow-xl">
          <p className="text-lg font-bold">Mom is calling…</p>
          <button
            autoFocus
            onClick={() => {
              setRinging(false);
              setOpenId(momCard.id);
            }}
            className="mt-3 min-h-12 w-full rounded-xl bg-emerald-500 font-bold text-white"
          >
            Answer
          </button>
        </div>
      )}

      {/* Bottom: the joystick */}
      {(info === "atm" || info === "mall") && (
        <InfoPanel
          kind={info}
          state={state}
          shopped={doneIds.includes(SETTINGS.story.shopId)}
          onBuy={() => {
            onShop();
            setInfo(null);
          }}
          onClose={() => setInfo(null)}
        />
      )}
      {info === "chai" && (
        <ChaiPanel
          state={state}
          onClose={() => {
            stopSpeaking();
            setInfo(null);
          }}
        />
      )}
      {info === "scam" && <ScamPanel onDecide={decideScam} />}

      {gigOffer && gigRunsLeft > 0 && !busy && (
        <div className="absolute inset-x-4 bottom-48 flex items-center gap-2 rounded-2xl bg-neutral-900/95 p-3 text-white shadow-xl">
          <p className="flex-1 text-sm">
            <b className="text-orange-300">Swiggo hub</b> · a {SETTINGS.gig.runSeconds}s delivery ride? Mood −{SETTINGS.gig.moodCost}.
          </p>
          <button onClick={() => { setGigOffer(false); onGig(); }} className="min-h-11 rounded-xl bg-orange-400 px-3 font-bold text-neutral-950">
            Ride
          </button>
          <button
            onClick={() => {
              setGigOffer(false);
              setGigSnoozed(true);
            }}
            className="min-h-11 rounded-xl px-3 font-bold ring-2 ring-neutral-700"
          >
            Not now
          </button>
        </div>
      )}

      {!busy && (
        <div className="absolute inset-x-0 bottom-2">
          <Joystick onMove={(x, z) => sceneRef.current?.setInput(x, z)} />
        </div>
      )}

      {/* The card, when you've met someone */}
      {openCard && (
        <div className="absolute inset-0 flex flex-col bg-black/40 p-4 pt-24 [@media(max-height:500px)]:pt-14 [@media(max-height:500px)]:pb-2">
          <div className="flex flex-1 flex-col rounded-3xl bg-neutral-950 p-4 [@media(max-height:500px)]:p-2">
            {memory && (
              <p className="mb-2 rounded-xl bg-amber-300/10 p-2 text-sm text-amber-200">
                <b>{openCard.character}:</b> &ldquo;{memory}&rdquo;
              </p>
            )}
            <SwipeCard key={openCard.id} card={openCard} seconds={seconds} reduceMotion={reduceMotion} onDecide={(a, t) => decide(openCard, a, t)} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Month number and the three numbers you watch while spending. */
function Hud({ state }: { state: GameState }) {
  return (
    // One short row that always fits beside the camera button, even on a 320 px phone:
    // short labels, small text, and the month as "M1".
    <div className="flex items-baseline justify-between gap-x-2 whitespace-nowrap text-xs">
      <span className="font-bold text-neutral-400" aria-label={`Month ${state.month}`}>M{state.month}</span>
      <span>
        <span className="text-neutral-400">Wants</span> <b>{rupees(state.wantsLeft)}</b>
      </span>
      <span>
        <span className="text-neutral-400">Cash</span> <b>{rupees(state.cash)}</b>
      </span>
      <span>
        <span className="text-neutral-400">Mood</span> <b className={state.happiness < SETTINGS.lowHappiness ? "text-red-400" : ""}>{state.happiness}</b>
      </span>
    </div>
  );
}
