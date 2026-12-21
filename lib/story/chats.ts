// Phone chats before each payday (idea 2). The messages are written by the team;
// code picks which ones show, from what actually happened in your run.

import chatsData from "@/data/chats.json";
import { SETTINGS } from "@/lib/engine/settings";
import { rupees } from "@/lib/format";
import { goalOnTrack } from "@/lib/engine/story";
import type { GameState } from "@/lib/engine/types";

export type ChatMessage = { month: number; from: string; text: string; when?: string };
const CHATS = chatsData as ChatMessage[];

/** Is this message's condition true for the run so far? */
function holds(when: string | undefined, s: GameState): boolean {
  const scam = s.history.find((h) => h.cardId === SETTINGS.story.scamId);
  switch (when) {
    case undefined:
      return true;
    case "onTrack":
      return goalOnTrack(s);
    case "behind":
      return !goalOnTrack(s);
    case "scamFell":
      return scam?.accepted === true;
    case "scamSafe":
      return scam?.accepted === false;
    case "lowHappiness":
      return s.happiness < SETTINGS.lowHappiness;
    case "debt":
      return s.debt > 0;
    default:
      return false; // unknown condition: don't show rather than guess
  }
}

/** The messages for this month, in order. */
export const chatsFor = (s: GameState) =>
  CHATS.filter((c) => c.month === s.month && holds(c.when, s)).map((c) => ({ ...c, text: fill(c.text) }));

/** Story amounts live in settings; the chat text names them with {tripCost} and {goal}. */
const fill = (text: string) =>
  text.replaceAll("{tripCost}", rupees(SETTINGS.story.tripCost)).replaceAll("{goal}", rupees(SETTINGS.story.goalAmount));
