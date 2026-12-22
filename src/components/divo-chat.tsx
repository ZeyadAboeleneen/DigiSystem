"use client";

import { RotateCcw, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { askDivo } from "@/lib/divo";
import { MOODS, type DivoTurn, type Mood } from "@/lib/divo-shared";

export type DivoLabels = {
  title: string;
  tagline: string;
  ready: string;
  thinking: string;
  readOnly: string;
  hello: string;
  placeholder: string;
  send: string;
  clear: string;
  chips: string[];
  errors: { not_configured: string; busy: string; failed: string };
};

type Line = DivoTurn & { error?: boolean };

const MIN_THINKING_MS = 450;
const KEEP_TURNS = 20;
const STORE = "divo-chat";

/** Users call him ديفو, دفيو or divo: drop the name when it is only used to call him. */
function stripCall(q: string) {
  return q.replace(/^\s*(يا\s+)?(ديڤو|ديفو|دفيو|divo)\s*[,،:!؟?]?\s*/i, "").trim() || q.trim();
}

export function DivoChat({ labels, dir }: { labels: DivoLabels; dir: "ltr" | "rtl" }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [mood, setMood] = useState<Mood>("greeting");
  const [shown, setShown] = useState<Mood>("greeting");
  const [fade, setFade] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the chat across page visits on this device only (it is never sent anywhere else).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "[]");
      if (Array.isArray(saved)) setLines(saved.slice(-KEEP_TURNS));
    } catch {}
  }, []);
  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(lines.slice(-KEEP_TURNS)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lines, pending]);

  // Face swap with a short fade; skipped when the user asks for less motion.
  useEffect(() => {
    if (mood === shown) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(mood);
    setFade(true);
    const t = setTimeout(() => {
      setShown(mood);
      setFade(false);
    }, 150);
    return () => clearTimeout(t);
  }, [mood, shown]);

  const ask = (raw: string) => {
    const q = stripCall(raw);
    if (!q || pending) return;
    const history: Line[] = [...lines, { role: "user", text: q }];
    setLines(history);
    setText("");
    setMood("thinking");
    start(async () => {
      const began = Date.now();
      const reply = await askDivo(history.filter((l) => !l.error).slice(-KEEP_TURNS).map(({ role, text }) => ({ role, text })));
      const wait = MIN_THINKING_MS - (Date.now() - began);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      setMood(reply.mood);
      setLines((l) => [...l, reply.ok ? { role: "assistant", text: reply.text } : { role: "assistant", text: labels.errors[reply.reason], error: true }]);
    });
  };

  const reset = () => {
    setLines([]);
    setMood("greeting");
  };

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      {/* Preload every face so a mood change never flashes empty. */}
      <div hidden>
        {MOODS.map((m) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={m} src={`/divo/${m}.webp`} alt="" />
        ))}
      </div>

      <header className="px-5 pb-4 pt-4">
        <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/divo/${shown}.webp`}
            alt={labels.title}
            width={80}
            height={80}
            className={`divo-float size-20 shrink-0 rounded-2xl transition-opacity duration-150 ${fade ? "opacity-0" : "opacity-100"}`}
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold">{labels.title}</h1>
            <p className="text-[13px] font-semibold text-blue-tint">{labels.tagline}</p>
            <p className="mt-1 text-xs text-muted" aria-live="polite">
              {pending ? labels.thinking : labels.ready}
            </p>
          </div>
          {lines.length > 0 && (
            <button
              type="button"
              onClick={reset}
              aria-label={labels.clear}
              title={labels.clear}
              className="self-start rounded-full border border-line p-2 text-muted"
            >
              <RotateCcw size={16} />
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 space-y-3 px-5 pb-4" dir={dir}>
        <Bubble role="assistant" text={labels.hello} />
        {lines.length === 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {labels.chips.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => ask(c)}
                className="rounded-full border border-blue/50 bg-blue/10 px-3.5 py-2 text-[13px] font-semibold active:scale-[0.98]"
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {lines.map((l, i) => (
          <Bubble key={i} role={l.role} text={l.text} error={l.error} />
        ))}
        {pending && (
          <div className="flex gap-1 px-2 py-3" aria-hidden>
            {[0, 1, 2].map((d) => (
              <span key={d} className="h-2 w-2 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${d * 150}ms` }} />
            ))}
          </div>
        )}
        <p className="pt-2 text-center text-xs text-muted">{labels.readOnly}</p>
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="sticky bottom-above-nav flex gap-2 bg-navy/90 px-5 py-2.5 backdrop-blur"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          maxLength={1000}
          dir="auto"
          className="h-11 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-base text-paper placeholder:text-muted/50 focus:border-blue-tint focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          aria-label={labels.send}
          className="flex size-11 items-center justify-center rounded-2xl bg-green text-navy disabled:opacity-50"
        >
          <SendHorizontal size={18} className={dir === "rtl" ? "-scale-x-100" : ""} />
        </button>
      </form>
    </div>
  );
}

function Bubble({ role, text, error }: { role: "user" | "assistant"; text: string; error?: boolean }) {
  const mine = role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <p
        dir="auto"
        className={`max-w-[85%] whitespace-pre-wrap rounded-3xl px-3.5 py-2.5 text-sm leading-relaxed ${
          mine
            ? "rounded-ee-md bg-blue text-paper"
            : error
              ? "rounded-es-md border border-danger/40 bg-danger/10 text-danger"
              : "rounded-es-md border border-line bg-surface"
        }`}
      >
        {text}
      </p>
    </div>
  );
}
