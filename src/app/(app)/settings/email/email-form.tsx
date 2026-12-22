"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Dict } from "@/i18n/en";
import { changeEmail, type EmailState } from "./actions";

const control =
  "h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-base text-paper placeholder:text-muted/50 focus:border-blue-tint focus:outline-none";

export function EmailForm({ current, t, s }: { current: string; t: Dict["auth"]; s: Dict["settings"] }) {
  const [state, action, pending] = useActionState(changeEmail, { step: "email", email: "" } as EmailState);
  const onCode = state.step === "code";
  const name = onCode ? "code" : "email";
  const [before, after] = t.codeHint.split("{email}");

  return (
    <form action={action} className="space-y-5" noValidate>
      <p className="text-sm text-muted">
        {s.emailCurrent} <span dir="ltr" className="font-semibold text-paper">{current}</span>
      </p>
      <div key={name} className="space-y-2">
        <label htmlFor={name} className="block text-sm font-semibold">{onCode ? t.code : s.emailNew}</label>
        <p id="hint" className="text-xs text-muted">
          {onCode ? <>{before}<span dir="ltr" className="text-paper">{state.email}</span>{after}</> : t.emailHint}
        </p>
        <input
          id={name}
          name={name}
          dir="ltr"
          required
          autoFocus={onCode}
          defaultValue={onCode ? "" : state.email}
          aria-describedby="hint error"
          aria-invalid={Boolean(state.error)}
          className={control}
          {...(onCode
            ? { inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6, placeholder: "••••••" }
            : { type: "email", inputMode: "email", autoComplete: "email", placeholder: "name@gmail.com" })}
        />
        {state.error && <p id="error" role="alert" className="text-sm text-danger">{state.error}</p>}
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className="h-12 flex-1 rounded-2xl bg-green text-[15px] font-bold text-navy disabled:opacity-60">
          {pending ? (onCode ? t.checking : t.sending) : onCode ? s.emailConfirm : s.emailSend}
        </button>
        <Link href="/settings" className="flex h-12 items-center rounded-2xl border border-line px-5 text-sm font-bold">{s.emailCancel}</Link>
      </div>
    </form>
  );
}
