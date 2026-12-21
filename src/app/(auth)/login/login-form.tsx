"use client";

import { useActionState } from "react";
import type { Dict } from "@/i18n/en";
import { checkCode, sendCode, type LoginState } from "./actions";

const initial: LoginState = { step: "email", email: "" };

const inputClass =
  "w-full rounded-2xl border border-line bg-surface-2 px-4 text-paper placeholder:text-muted/50 focus:border-blue-tint focus:outline-none";
const buttonClass =
  "h-14 w-full rounded-2xl bg-green text-base font-bold text-navy transition active:scale-[0.98] disabled:opacity-60";

export function LoginForm({ t }: { t: Dict["auth"] }) {
  const [sendState, sendAction, sending] = useActionState(sendCode, initial);

  if (sendState.step === "code") {
    return <CodeStep key={sendState.email} email={sendState.email} t={t} />;
  }

  return (
    <form action={sendAction} className="space-y-4" noValidate>
      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm font-semibold">
          {t.email}
        </label>
        <p id="email-hint" className="text-xs text-muted">
          {t.emailHint}
        </p>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
          required
          defaultValue={sendState.email}
          aria-describedby="email-hint email-error"
          aria-invalid={Boolean(sendState.error)}
          placeholder="name@gmail.com"
          className={`${inputClass} h-14 text-start text-base`}
        />
        {sendState.error && (
          <p id="email-error" role="alert" className="text-sm text-danger">
            {sendState.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={sending} className={buttonClass}>
        {sending ? t.sending : t.sendCode}
      </button>
    </form>
  );
}

function CodeStep({ email, t }: { email: string; t: Dict["auth"] }) {
  const [state, action, checking] = useActionState(checkCode, { step: "code", email });
  const [before, after] = t.codeHint.split("{email}");

  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-2">
        <label htmlFor="code" className="block text-sm font-semibold">
          {t.code}
        </label>
        <p id="code-hint" className="text-xs text-muted">
          {before}
          <span dir="ltr" className="text-paper">
            {email}
          </span>
          {after}
        </p>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          autoFocus
          dir="ltr"
          aria-describedby="code-hint code-error"
          aria-invalid={Boolean(state.error)}
          placeholder="••••••"
          className={`${inputClass} h-16 text-center text-3xl font-bold tracking-[0.5em]`}
        />
        {state.error && (
          <p id="code-error" role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={checking} className={buttonClass}>
        {checking ? t.checking : t.enter}
      </button>
      <button
        type="button"
        onClick={() => location.reload()}
        className="h-12 w-full rounded-2xl text-sm font-semibold text-blue-tint"
      >
        {t.changeEmail}
      </button>
    </form>
  );
}
