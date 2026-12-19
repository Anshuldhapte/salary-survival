// POST /api/director: next month's cards from the AI Event Director.
// The browser sends the run; this server route (where the key lives) decides the target,
// asks the AI, checks the reply, retries once, and otherwise says "use the hand-written cards".

import { NextResponse } from "next/server";
import { askJson, aiEnabled } from "@/lib/ai/provider";
import { DIRECTOR_SYSTEM, directorRequest } from "@/lib/ai/directorPrompt";
import { CHARACTERS, DRAFT_SCHEMA, checkCards, pickTarget, type PastChoice } from "@/lib/engine/director";
import type { GameState } from "@/lib/engine/types";

type Body = { month: number; state: GameState; past: PastChoice[] };

/** Only the fields the Director needs, checked, so a broken or edited request can't crash it. */
function readBody(b: unknown): Body | null {
  const body = b as Body;
  if (!body || typeof body.month !== "number" || !body.state || !Array.isArray(body.past)) return null;
  const past = body.past
    .filter((p) => p && CHARACTERS.includes(p.character) && typeof p.text === "string" && typeof p.accepted === "boolean")
    .slice(-12) // a year at most
    .map((p) => ({ ...p, text: p.text.slice(0, 120) })); // card texts are short; anything longer is cut
  return { month: body.month, state: body.state, past };
}

export async function POST(request: Request) {
  const body = readBody(await request.json().catch(() => null));
  if (!body) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (!aiEnabled()) return NextResponse.json({ cards: null, source: "pool", reason: "no AI key" });

  const target = pickTarget(body.state, body.past);
  const prompt = directorRequest(body.month, target, body.past);
  // Invalid reply: retry once, then fall back to the hand-written pool.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const cards = checkCards(await askJson(DIRECTOR_SYSTEM, prompt, DRAFT_SCHEMA), target, body.month);
    if (cards) return NextResponse.json({ cards, source: "ai", weakSpot: target.weakSpot, attempt });
  }
  return NextResponse.json({ cards: null, source: "pool", reason: "AI reply failed the check twice", weakSpot: target.weakSpot });
}
