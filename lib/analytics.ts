// Play-testing analytics, for proof that real people played (Milestone 3).
//
// - PostHog: a few named events (run started, month ended, level ended), so we can see
//   how far each tester got. Sent with a plain fetch to PostHog's capture endpoint, so
//   there's no extra library in the bundle.
// - Microsoft Clarity (session recordings) is a script tag in app/layout.tsx.
//
// Both stay OFF unless their key is set in the environment (.env.local or Vercel):
//   NEXT_PUBLIC_POSTHOG_KEY, NEXT_PUBLIC_POSTHOG_HOST, NEXT_PUBLIC_CLARITY_ID
// These are public project keys (they can only send data, not read it), so they're
// allowed in browser code. No names, emails or typed text are ever sent: only a random
// player id and game numbers.

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/** A random id for this browser, so one tester's events group together. Not linked to a person. */
function playerId() {
  const k = "salary-survival-player";
  let id = localStorage.getItem(k);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(k, id);
  }
  return id;
}

export function track(event: string, properties: Record<string, string | number | boolean> = {}) {
  if (!KEY || typeof window === "undefined") return;
  try {
    void fetch(`${HOST}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: KEY, event, distinct_id: playerId(), properties: { ...properties, $current_url: location.origin } }),
      keepalive: true, // still sent if the tab closes right after
    }).catch(() => {});
  } catch {
    // Analytics must never break the game.
  }
}
