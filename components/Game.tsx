"use client";
// The game's "director": it holds the state and decides which screen to show.
// All the rules live in lib/engine; this file only wires screens to them,
// plus saving (lib/save), sound and screen shake (lib/feedback).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import cardsData from "@/data/cards-level1.json";
import { SETTINGS } from "@/lib/engine/settings";
import { applyBudget, applyCard, applyScam, applyShop, endMonth, minimumDue, newGame } from "@/lib/engine/month";
import { cardsForMonth, deckForSeed } from "@/lib/engine/deck";
import { aiCardsForMonth } from "@/lib/engine/director";
import { fetchDirectorCards } from "@/lib/directorClient";
import { coachFacts } from "@/lib/engine/coachAi";
import { fetchCoachLine, type AiCoach } from "@/lib/coachClient";
import { newSeed } from "@/lib/engine/rng";
import { moneyHealthScore } from "@/lib/engine/score";
import type { Card, GameState, Jars, MonthReport } from "@/lib/engine/types";
import { recordScore, saveRun, saveSettings, useSave, type Settings as SettingsData } from "@/lib/save";
import { setMuted } from "@/lib/sound";
import { preloadSamples } from "@/lib/samples";
import { track } from "@/lib/analytics";
import { applyGig, gigRunsLeft } from "@/lib/engine/gig";
import { SWIGGO_HUB } from "@/lib/city/world";
import DeliveryRush from "./gig/DeliveryRush";
import { setVoiceMuted } from "@/lib/voice";
import { useFeedback } from "@/lib/feedback";
import { useSystemReducedMotion } from "@/lib/useReducedMotion";
import Welcome from "./Welcome";
import Splash from "./Splash";
import Payday from "./Payday";
import Phone from "./Phone";
import Budget from "./Budget";
import City from "./city/City";
import MonthEnd from "./MonthEnd";
import LevelEnd from "./LevelEnd";
import SettingsSheet from "./SettingsSheet";

const ALL_CARDS = cardsData as Card[];

type Screen = "splash" | "welcome" | "phone" | "payday" | "budget" | "month" | "gig" | "month-end" | "level-end";

export default function Game() {
  const save = useSave();
  const systemReducedMotion = useSystemReducedMotion();
  const [screen, setScreen] = useState<Screen>("splash"); // every visit opens on the logo
  const endSplash = useCallback(() => setScreen((s) => (s === "splash" ? "welcome" : s)), []);
  const [game, setGame] = useState<GameState>(() => newGame(0));
  const [monthStart, setMonthStart] = useState<GameState>(game); // state before payday, for the score change
  const [doneIds, setDoneIds] = useState<string[]>([]); // cards decided this month
  const [report, setReport] = useState<MonthReport | null>(null);
  const [aiCoach, setAiCoach] = useState<AiCoach | null>(null); // the AI's month-end line, if it came
  const shownReport = useRef<MonthReport | null>(null); // which month end is on screen
  const [result, setResult] = useState({ previousBest: null as number | null, isNewBest: false });
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Motion is reduced if the player asked in Settings OR their phone asks for it.
  const reduceMotion = save.settings.reduceMotion || systemReducedMotion;
  const { target, feedback, flashKey } = useFeedback(reduceMotion);

  // Keep the sound module in step with the saved mute setting.
  useEffect(() => {
    setMuted(save.settings.muted);
    preloadSamples();
    setVoiceMuted(save.settings.muted);
  }, [save.settings.muted]);

  // The deck is rebuilt from the seed, so a saved run gets back the exact same cards.
  const deck = useMemo(() => deckForSeed(ALL_CARDS, game.seed), [game.seed]);
  // This month's cards: the AI Director's if it wrote them in time, else the hand-written deck.
  const aiCards = aiCardsForMonth(game, game.month);
  const monthCards = aiCards.length === SETTINGS.level1.cardsPerMonth ? aiCards : cardsForMonth(deck, game.month);
  const knownCards = useMemo(() => [...ALL_CARDS, ...game.aiCards], [game.aiCards]);

  // ---- AI Event Director: write next month's cards in the background ----
  // Asked during month end, so the player never waits. Cards that arrive after their
  // month has started are thrown away, so the cards never change in the middle of a month.
  const startedMonth = useRef(0); // the month whose cards are locked in (budget confirmed)
  const asked = useRef(new Set<string>()); // "seed:month" already requested
  const askDirector = (state: GameState) => {
    const month = state.month;
    const key = `${state.seed}:${month}`;
    if (month < SETTINGS.director.firstAiMonth || state.status !== "playing" || asked.current.has(key)) return;
    if (aiCardsForMonth(state, month).length > 0) return; // already written (a resumed run)
    asked.current.add(key);
    fetchDirectorCards(state, month, ALL_CARDS).then((cards) => {
      track("director_cards", { month, source: cards ? "ai" : "pool" });
      if (!cards) return;
      setGame((g) => {
        if (g.seed !== state.seed || g.month !== month || startedMonth.current >= month) return g; // too late
        const next = { ...g, aiCards: [...g.aiCards, ...cards] };
        // The saved payday state gets them too, so a reload replays the same cards. Saving
        // tells other components to re-render, which React forbids mid-update: do it just after.
        queueMicrotask(() => saveRun(next));
        return next;
      });
    });
  };

  // A new month: autosave here (a safe point between months), read the phone, then payday.
  const toPayday = (state: GameState) => {
    saveRun(state);
    askDirector(state); // in case month end didn't (a resumed run)
    setMonthStart(state);
    setScreen("phone");
  };
  const openPayday = () => {
    setScreen("payday");
    feedback("payday");
  };

  // Start a new run with a fresh random seed.
  const start = () => {
    const fresh = newGame(newSeed());
    startedMonth.current = 0; // a new run: no month locked yet
    track("run_started", { resumed: false });
    setGame(fresh);
    toPayday(fresh);
  };

  // Continue the run saved at the last payday.
  const resume = () => {
    if (!save.run) return;
    startedMonth.current = 0;
    track("run_started", { resumed: true, month: save.run.month });
    setGame(save.run);
    toPayday(save.run);
  };

  // The player confirmed the budget: split the salary into the jars.
  const confirmBudget = (jars: Jars) => {
    startedMonth.current = game.month; // this month's cards are now fixed
    feedback("tap");
    setGame(applyBudget(game, jars));
    setDoneIds([]);
    setBackFromGig(false);
    setScreen("month");
  };

  // A card was decided (swiped, tapped or timed out) after meeting someone in the city.
  const decideCard = (card: Card, accepted: boolean, timedOut: boolean) => {
    feedback(accepted ? "yes" : "no");
    // Functional updates: the card flies off before this runs, so use the latest state.
    setGame((g) => applyCard(g, card, accepted, timedOut));
    setDoneIds((d) => [...d, card.id]);
  };

  // The stranger at the bus stop: did the player read out the OTP?
  const decideScam = (saidOtp: boolean) => {
    feedback(saidOtp ? "strike" : "yes");
    setGame((g) => applyScam(g, saidOtp));
    setDoneIds((d) => [...d, SETTINGS.story.scamId]);
  };

  // The ShopKart sale: one impulse buy a month (the engine decides the cost).
  const shop = () => {
    feedback("yes");
    setGame((g) => applyShop(g));
    setDoneIds((d) => [...d, SETTINGS.story.shopId]);
  };

  // Delivery rush: the ride counts drops and coins; the engine decides the pay.
  const [backFromGig, setBackFromGig] = useState(false);
  const finishGig = (deliveries: number, coins: number) => {
    const after = applyGig(game, deliveries, coins);
    track("gig_ride", { month: game.month, deliveries, coins, earned: after.cash - game.cash });
    setGame(after);
    setBackFromGig(true);
    setScreen("month");
  };

  // The player walked home with every card decided: the month ends.
  const goHome = () => {
    const ended = endMonth(monthStart, game);
    setGame(ended.state);
    askDirector(ended.state); // write next month while the player reads the debrief
    // Save the result right away, so reloading can't undo a strike or replay the month.
    if (ended.state.status === "playing") saveRun(ended.state);
    else setResult(recordScore(ended.report.scoreAfter)); // also clears the saved run
    setReport(ended.report);
    // The AI coach: the rule-based line shows now; the AI's line replaces it if it arrives
    // while this month end is still on screen (matched by the report object).
    setAiCoach(null);
    const report = ended.report;
    shownReport.current = report;
    // The coach talks about the month as judged (before Mom's Diwali trip is paid).
    fetchCoachLine(coachFacts(ended.judged, report, knownCards)).then((line) => {
      track("coach_line", { month: report.month, source: line ? "ai" : "rules" });
      if (line && shownReport.current === report) setAiCoach(line); // too late = ignored
    });
    setScreen("month-end");
    track("month_ended", { month: game.month, score: moneyHealthScore(ended.state), strikes: ended.state.strikes });
    feedback(ended.report.strikes.length > 0 ? "strike" : "monthEnd");
  };

  // From Month end: either the next payday, or the level result (saving the score).
  const finalScore = report?.scoreAfter ?? moneyHealthScore(game);
  const afterMonthEnd = () => {
    shownReport.current = null; // leaving month end: a late coach line is no longer wanted
    if (game.status === "playing") return toPayday(game);
    // The level is judged on the score before Mom's Diwali trip (see endMonth).
    track("level_ended", { won: game.status === "level-complete", score: finalScore, month: game.month });
    setScreen("level-end");
    feedback(game.status === "level-complete" ? "win" : "lose");
  };

  const changeSettings = (s: SettingsData) => {
    saveSettings(s);
    setMuted(s.muted);
    if (!s.muted) feedback("tap"); // let them hear that sound is on
  };

  const screenView = (() => {
    switch (screen) {
      case "splash":
        return <Splash onDone={endSplash} />;
      case "welcome":
        return (
          <Welcome
            bestScore={save.bestScore}
            savedMonth={save.run?.month ?? null}
            onStart={start}
            onContinue={resume}
            onSettings={() => setSettingsOpen(true)}
          />
        );
      case "phone":
        return <Phone state={game} reduceMotion={reduceMotion} onNext={openPayday} />;
      case "payday":
        return <Payday month={game.month} salary={SETTINGS.level1.salary} reduceMotion={reduceMotion} onNext={() => setScreen("budget")} />;
      case "budget":
        return (
          <Budget month={game.month} salary={SETTINGS.level1.salary} startJars={game.jars} minimumDue={minimumDue(game)} onDone={confirmBudget} />
        );
      case "month":
        return (
          <City
            state={game}
            cards={monthCards}
            allCards={knownCards}
            doneIds={doneIds}
            seconds={save.settings.relaxed ? 0 : SETTINGS.level1.cardSeconds}
            reduceMotion={reduceMotion}
            onDecide={decideCard}
            onScam={decideScam}
            onShop={shop}
            onGoHome={goHome}
            gigRunsLeft={gigRunsLeft(game)}
            onGig={() => setScreen("gig")}
            spawn={backFromGig ? { x: SWIGGO_HUB.x + 3, z: SWIGGO_HUB.z } : undefined}
          />
        );
      case "gig":
        return (
          <DeliveryRush
            seed={(game.seed ^ (game.month * 7919 + game.gigRuns * 104729)) >>> 0}
            runsLeft={gigRunsLeft(game)}
            reduceMotion={reduceMotion}
            onDone={finishGig}
            onCancel={() => {
              setBackFromGig(true);
              setScreen("month");
            }}
          />
        );
      case "month-end":
        return report && <MonthEnd state={game} report={report} aiCoach={aiCoach} reduceMotion={reduceMotion} onNext={afterMonthEnd} />;
      case "level-end":
        return (
          <LevelEnd
            state={game}
            score={finalScore}
            tripCost={report?.tripCost ?? 0}
            bestScore={result.previousBest}
            isNewBest={result.isNewBest}
            onRestart={() => setScreen("welcome")}
          />
        );
    }
  })();

  return (
    <>
      {/* Only this wrapper shakes; key={screen} replays the enter animation on each screen. */}
      <div ref={target} key={screen} className="screen-enter flex flex-1 flex-col">
        {screenView}
      </div>
      {/* Red flash on a strike. With reduced motion it is a slow tint instead. */}
      {flashKey > 0 && (
        <div
          key={flashKey}
          aria-hidden
          className={`pointer-events-none fixed inset-0 bg-red-600 ${reduceMotion ? "tint-once" : "flash-once"}`}
        />
      )}
      <SettingsSheet open={settingsOpen} settings={save.settings} onChange={changeSettings} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
