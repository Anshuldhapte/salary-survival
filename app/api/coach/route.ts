// POST /api/coach: the AI's one-line month-end debrief, with the library tip it used.
// The browser sends the month's facts (gathered by code); this route retrieves the tips,
// asks the AI, checks the line, retries once, and otherwise says "keep the rule-based line".

import { NextResponse } from "next/server";
import { askJson, aiEnabled } from "@/lib/ai/provider";
import { COACH_SYSTEM, coachRequest, tipsFor } from "@/lib/ai/coachPrompt";
import { checkCoach, coachSchema, coachTags, type CoachFacts } from "@/lib/engine/coachAi";
import { SETTINGS } from "@/lib/engine/settings";

/** The facts, checked field by field, so an edited request can't smuggle in instructions. */
function readFacts(b: unknown): CoachFacts | null {
  const f = b as CoachFacts;
  const nums = [f?.month, f?.borrowed, f?.overspent, f?.interest, f?.scoreBefore, f?.scoreAfter, f?.happiness, f?.emergencyMonths, f?.sipStreak, f?.debt];
  if (!nums.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  if (!Array.isArray(f.choices) || !Array.isArray(f.strikes) || typeof f.point !== "string") return null;
  return {
    ...f,
    choices: f.choices.slice(0, 4).map((c) => ({ who: c.who, text: String(c.text).slice(0, 120), answer: c.answer })),
    strikes: f.strikes.filter((s) => ["missed-emi", "burnout", "scam"].includes(s)),
    point: f.point.slice(0, 200),
  };
}

export async function POST(request: Request) {
  const facts = readFacts(await request.json().catch(() => null));
  if (!facts) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (!aiEnabled()) return NextResponse.json({ line: null, reason: "no AI key" });

  const tips = tipsFor(coachTags(facts));
  if (tips.length === 0) return NextResponse.json({ line: null, reason: "no tips" });
  const ids = tips.map((t) => t.id);
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reply = await askJson(COACH_SYSTEM, coachRequest(facts, tips), coachSchema(ids), SETTINGS.coach.timeoutMs);
    const ok = checkCoach(reply, facts, ids);
    if (ok) {
      const tip = tips.find((t) => t.id === ok.tipId)!;
      return NextResponse.json({ line: ok.line, source: tip.source, url: tip.url, tip: tip.text, attempt });
    }
  }
  return NextResponse.json({ line: null, reason: "AI line failed the check twice" });
}
