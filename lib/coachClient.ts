// Browser side of the AI coach: asks the server route for this month's line.
// Never throws: any problem means null, and the rule-based line stays on screen.

import { SETTINGS } from "./engine/settings";
import type { CoachFacts } from "./engine/coachAi";

export type AiCoach = { line: string; source: string; url: string; tip: string };

export async function fetchCoachLine(facts: CoachFacts): Promise<AiCoach | null> {
  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(facts),
      signal: AbortSignal.timeout(SETTINGS.coach.timeoutMs * 2 + 2_000), // two tries on the server, plus the trip
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AiCoach> & { line: unknown };
    if (typeof data.line !== "string" || typeof data.source !== "string" || typeof data.url !== "string") return null;
    // Only links into the team's library sources (https), never anything else.
    if (!data.url.startsWith("https://")) return null;
    return { line: data.line, source: data.source, url: data.url, tip: String(data.tip ?? "") };
  } catch {
    return null;
  }
}
