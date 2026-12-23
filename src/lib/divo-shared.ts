// Shared between the DIVO server action and the chat page.

export const MOODS = ["greeting", "happy", "explaining", "confident", "thinking", "working", "unsure", "sad", "celebrating", "wink", "surprised", "sleepy", "error"] as const;
export type Mood = (typeof MOODS)[number];

export type DivoTurn = { role: "user" | "assistant"; text: string };
/** What a partner can teach him that a question means. */
export const TEACHABLE = ["cash", "month", "owes", "renewals", "servers", "price", "count", "mine"] as const;
export type Teachable = (typeof TEACHABLE)[number];

/** id: the saved question, there only when it can be corrected. lost: he didn't understand it. */
export type DivoReply =
  | { ok: true; text: string; mood: Mood; id?: string; lost?: boolean }
  | { ok: false; reason: "failed"; mood: Mood };
