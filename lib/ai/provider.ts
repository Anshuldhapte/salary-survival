// The ONE file that talks to an AI provider. Server only: never import it from a component.
// To switch provider (for whatever Mesa's key turns out to be), change this file only:
// every caller just asks for "JSON matching this schema" and gets back data or null.
//
// Env vars (in .env.local, and in Vercel's settings):
//   ANTHROPIC_API_KEY  the key. Without it, askJson returns null and the game uses
//                      the hand-written cards, so the game always works offline.
//   AI_MODEL           optional, defaults to claude-opus-5-5.

import Anthropic from "@anthropic-ai/sdk";
import { SETTINGS } from "@/lib/engine/settings";

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
const getClient = () => {
  if (!process.env.ANTHROPIC_API_KEY) return null; // no key: AI is off, the game falls back
  client ??= new Anthropic({
    timeout: SETTINGS.director.timeoutMs,
    maxRetries: 1,
  });
  return client;
};

/** Is an AI key set up on this server? */
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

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
  const ai = getClient();
  if (!ai) return null;
  try {
    const response = await ai.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 4_000,
        system,
        messages: [{ role: "user", content: user }],
        // Short creative writing: low effort keeps it quick on a phone.
        output_config: {
          effort: "low",
          format: { type: "json_schema", schema },
        },
        // If the model declines, the API retries on Anthropic's recommended fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { timeout: timeoutMs },
    );
    if (
      response.stop_reason === "refusal" ||
      response.stop_reason === "max_tokens"
    )
      return null;
    const text = response.content.find((b) => b.type === "text");
    return text && text.type === "text" ? JSON.parse(text.text) : null;
  } catch (error) {
    // Network, rate limit, bad key or bad JSON: log it on the server, let the caller fall back.
    if (error instanceof Anthropic.APIError)
      console.error(`AI ${error.status}: ${error.message}`);
    else console.error("AI reply unusable:", error);
    return null;
  }
}
