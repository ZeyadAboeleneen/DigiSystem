// Shared between the DIVO server action and the chat page.

export const MOODS = ["greeting", "happy", "explaining", "confident", "thinking", "working", "unsure", "sad", "celebrating", "wink", "surprised", "sleepy", "error"] as const;
export type Mood = (typeof MOODS)[number];

export type DivoTurn = { role: "user" | "assistant"; text: string };
export type DivoReply =
  | { ok: true; text: string; mood: Mood }
  | { ok: false; reason: "not_configured" | "busy" | "failed"; mood: Mood };
