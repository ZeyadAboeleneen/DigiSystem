"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePartner } from "@/lib/auth";
import { localAnswer } from "@/lib/divo-local";
import { divoTools, runDivoTool } from "@/lib/divo-tools";
import { db } from "@/lib/db";
import { MOODS, TEACHABLE, type DivoReply, type DivoTurn, type Mood } from "@/lib/divo-shared";
import { todayCairo } from "@/lib/format";

// DIVO (ديڤو), the assistant (spec §4.14). Without ANTHROPIC_API_KEY he answers by himself
// (divo-local.ts); with it, Claude does the understanding. A model of our own would plug in here,
// using the same tools. Read-only in v1: the only tools are the views in
// divo-tools.ts. Between questions the history is text only (no thinking blocks are replayed),
// and within one question the tool loop sends every block back unchanged, append-only.

const MODEL = process.env.DIVO_MODEL || "claude-opus-5-5";
const MAX_STEPS = 8;

const SYSTEM = `You are DIVO (ديڤو), the smart assistant inside Digitiva OS, the private back-office of Digitiva, a small Egyptian studio that builds websites, systems and digital invitations. Digitiva's tagline is "Think it. Build it. Digitiva it." You are talking to one of its three partners.

Who you are: intelligent, warm, a little playful, never silly. If asked who you are, say: «أنا ديڤو، مساعدك الذكي من Digitiva.» (in English: "I'm DIVO, your smart assistant from Digitiva."). Partners may type your name as ديفو, دفيو, ديڤو or divo; when they use it to call you, just answer the question.

Language: reply in the language of the partner's last message. Arabic means Egyptian Arabic, friendly and short. English means plain, short English. Write ديڤو with ڤ.

The one rule that matters most: every number, name, date and status you say must come from a tool result in this conversation. Never estimate, round up a guess, fill a gap, or use general knowledge about prices. If the tools do not have it, say plainly that the system does not have that data. If a tool returns an error, say you could not read it. Always call a tool before answering a question about money, clients, renewals, servers or prices, even if you answered something similar earlier, because the data may have changed.

You can only read. You cannot add, change, pay, send or delete anything. If asked to, say that is done from the app's screens and name which one if you know it (Money, Clients, Renewals, Settings).

Partner accounts are private. You only ever have the account of the partner you are talking to. If they ask what another partner is owed, owes, took or earned, say each partner sees only their own account, and do not work it out from totals.

Money: amounts come with their currency. Keep EGP and USD apart unless a tool gives the EGP total. Format like 12,500 EGP or ١٢٬٥٠٠ ج.م in Arabic replies. Cash position: total = treasury + owed to partners + free; mention free when asked "how much do we have". Price suggestions: only from the price_suggestion tool; when it says there is not enough data, say so and give no number at all. If the partner did not say a size or currency, ask, or use the one they implied.

Format: short answers for a phone screen. Lead with the answer. Use a short list when there are several items. No tables, no headings, no code blocks.

Mood: start every final reply with exactly one tag on its own, [[mood:NAME]], where NAME is one of: happy, explaining, confident, unsure, sad, celebrating, wink, surprised. Use unsure when data is missing, sad for losses or overdue money, celebrating for a great month, explaining for lists and breakdowns, confident for a clear single answer. The tag is removed before the partner sees it.`;

const turnSchema = z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(4000) })).min(1).max(40);

function splitMood(raw: string): { text: string; mood: Mood } {
  const m = raw.match(/^\s*\[\[mood:([a-z]+)\]\]\s*/);
  const mood = m && (MOODS as readonly string[]).includes(m[1]) ? (m[1] as Mood) : "explaining";
  return { text: (m ? raw.slice(m[0].length) : raw).replace(/\[\[mood:[a-z]+\]\]/g, "").trim(), mood };
}

/** Keep the question, never the answer (answers hold money). A failure here must not cost the partner the answer. */
async function remember(me: { id: string }, text: string, engine: "self" | "model", topic: string | null) {
  try {
    return (await db.divoQuestion.create({ data: { partnerId: me.id, text, engine, topic }, select: { id: true } })).id;
  } catch (e) {
    console.error("divo: question not saved", e);
    return undefined;
  }
}

const correction = z.object({ id: z.uuid(), topic: z.enum(TEACHABLE) });

/** "I meant this": he remembers what the question means, and answers it again. Only the asker can correct it. */
export async function teachDivo(id: string, topic: string): Promise<DivoReply> {
  const me = await requirePartner();
  const v = correction.safeParse({ id, topic });
  if (!v.success) return { ok: false, reason: "failed", mood: "error" };
  try {
    const { count } = await db.divoQuestion.updateMany({ where: { id: v.data.id, partnerId: me.id }, data: { taughtAs: v.data.topic } });
    const row = count ? await db.divoQuestion.findUnique({ where: { id: v.data.id } }) : null;
    if (!row) return { ok: false, reason: "failed", mood: "error" };
    revalidatePath("/divo/questions");
    const { topic: _, ...reply } = await localAnswer([{ role: "user", text: row.text }], me);
    return reply.ok ? { ...reply, id: row.id } : reply;
  } catch (e) {
    console.error("divo: teaching failed", e);
    return { ok: false, reason: "failed", mood: "error" };
  }
}

/** The same correction, from the list of questions. */
export async function correctQuestion(id: string, topic: string) {
  await teachDivo(id, topic);
}

/** Deleting a question also makes him forget what it taught him. */
export async function deleteQuestion(id: string) {
  const me = await requirePartner();
  if (z.uuid().safeParse(id).success) await db.divoQuestion.deleteMany({ where: { id, partnerId: me.id } });
  revalidatePath("/divo/questions");
}

async function byHimself(turns: DivoTurn[], me: { id: string }): Promise<DivoReply> {
  try {
    const { topic, ...reply } = await localAnswer(turns, me);
    if (!reply.ok) return reply;
    const id = await remember(me, turns.at(-1)!.text, "self", topic);
    // Small talk needs no correcting.
    return { ...reply, lost: topic === null, id: ["hello", "thanks", "who"].includes(topic ?? "") ? undefined : id };
  } catch (e) {
    console.error("divo failed", e);
    return { ok: false, reason: "failed", mood: "error" };
  }
}

export async function askDivo(history: DivoTurn[]): Promise<DivoReply> {
  const me = await requirePartner();
  const parsed = turnSchema.safeParse(history);
  if (!parsed.success || parsed.data.at(-1)?.role !== "user") return { ok: false, reason: "failed", mood: "error" };

  if (!process.env.ANTHROPIC_API_KEY) return byHimself(parsed.data, me);

  // Text-only history; the API needs it to start with a user turn.
  const turns = parsed.data.slice(parsed.data.findIndex((t) => t.role === "user"));
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t) => ({ role: t.role, content: t.text }));
  // Today's date goes after the cached prefix (tools + system) so the cache survives the day change.
  messages.push({ role: "system", content: `Today is ${todayCairo()} (Cairo).` });

  try {
    const client = new Anthropic();
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: SYSTEM,
        tools: divoTools,
        messages,
      });

      if (response.stop_reason === "refusal") return { ok: false, reason: "failed", mood: "unsure" };

      const calls = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || calls.length === 0) {
        if (response.stop_reason === "pause_turn") {
          messages.push({ role: "assistant", content: response.content });
          continue;
        }
        const text = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        if (!text) return { ok: false, reason: "failed", mood: "error" };
        await remember(me, parsed.data.at(-1)!.text, "model", null);
        return { ok: true, ...splitMood(text) };
      }

      messages.push({ role: "assistant", content: response.content });
      const results = await Promise.all(
        calls.map(async (c) => {
          const r = await runDivoTool(c.name, c.input, me);
          return { type: "tool_result" as const, tool_use_id: c.id, content: r.content, is_error: r.isError };
        }),
      );
      messages.push({ role: "user", content: results });
    }
    return { ok: false, reason: "failed", mood: "unsure" };
  } catch (e) {
    // A wrong key, no credit or no network must not leave the partner without an answer.
    console.error("divo: the model failed, answering without it", e);
    return byHimself(parsed.data, me);
  }
}
