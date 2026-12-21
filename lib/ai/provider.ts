// The ONE file that talks to an AI provider. Server only: never import it from a component.
// Every caller just asks for "JSON matching this schema" and gets back data or null, so the
// provider can change here without touching the rest of the game.
//
// Two providers, picked by which key is set (in .env.local, and in Vercel's settings):
//   ANTHROPIC_API_KEY  Claude (paid). Optional AI_MODEL, default claude-opus-5-5.
//   GEMINI_API_KEY     Google Gemini (has a free tier). Optional GEMINI_MODEL.
// If both are set, Claude is used. With neither, askJson returns null and the game uses
// the hand-written cards, so the game always works offline.

import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { SETTINGS } from "@/lib/engine/settings";

type Provider = "claude" | "gemini";

/** Which provider this server will use, or null if no key is set. */
function provider(): Provider | null {
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return null;
}

/** Is an AI key set up on this server? */
export const aiEnabled = () => provider() !== null;

/** The model that writes, for logs and the review sheet. */
export function aiModel(): string {
  if (provider() === "gemini") return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return process.env.AI_MODEL || "claude-opus-5-5";
}

let claude: Anthropic | null = null;
let gemini: GoogleGenAI | null = null;

/**
 * Asks the model for JSON in the given schema. Returns the parsed object, or null if the AI
 * is off, refused, timed out or sent something that isn't JSON. Callers still CHECK the
 * result: the schema guarantees the shape, not that the numbers are allowed.
 */
export async function askJson(
  system: string,
  user: string,
  schema: Record<string, unknown>,
  timeoutMs: number = SETTINGS.director.timeoutMs,
): Promise<unknown | null> {
  try {
    const which = provider();
    if (which === "claude") return await askClaude(system, user, schema, timeoutMs);
    if (which === "gemini") return await askGemini(system, user, schema, timeoutMs);
    return null; // no key: AI is off, the game falls back
  } catch (error) {
    // Network, rate limit, bad key or bad JSON: log it on the server, let the caller fall back.
    if (error instanceof Anthropic.APIError) console.error(`AI ${error.status}: ${error.message}`);
    else console.error("AI reply unusable:", error);
    return null;
  }
}

async function askClaude(system: string, user: string, schema: Record<string, unknown>, timeoutMs: number) {
  claude ??= new Anthropic({ timeout: SETTINGS.director.timeoutMs, maxRetries: 0 }); // the route retries once itself; SDK retries would outlast the browser
  const response = await claude.beta.messages.create(
    {
      model: aiModel(),
      max_tokens: 4_000,
      system,
      messages: [{ role: "user", content: user }],
      // Short creative writing: low effort keeps it quick on a phone.
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      // If the model declines, the API retries on Anthropic's recommended fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    },
    { timeout: timeoutMs },
  );
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  const text = response.content.find((b) => b.type === "text");
  return text && text.type === "text" ? JSON.parse(text.text) : null;
}

async function askGemini(system: string, user: string, schema: Record<string, unknown>, timeoutMs: number) {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await gemini.models.generateContent({
    model: aiModel(),
    contents: user,
    config: {
      systemInstruction: system,
      maxOutputTokens: 4_000,
      // Gemini's version of "reply only in this JSON shape".
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });
  // No text means it was blocked or cut off: treat it like a refusal.
  return response.text ? JSON.parse(response.text) : null;
}
