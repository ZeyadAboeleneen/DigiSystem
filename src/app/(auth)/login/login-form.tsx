"use client";

import { useActionState, useEffect } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Dict } from "@/i18n/en";
import { checkCode, sendCode, type LoginState } from "./actions";

const initial: LoginState = { step: "email", email: "" };

const inputClass =
  "w-full rounded-2xl border border-line bg-surface/80 px-4 text-paper transition placeholder:text-muted/50 focus:border-blue-tint focus:bg-surface-2 focus:shadow-[0_0_0_4px_rgb(17_162_235/0.15)] focus:outline-none";
const buttonClass =
  "group flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-green text-[15px] font-bold text-navy shadow-[0_10px_28px_-12px_rgb(27_165_86/0.8)] transition active:scale-[0.98] disabled:opacity-60";

/** The arrow points forward in either language and nudges on press. */
function Forward() {
  return (
    <>
      <ArrowRight size={18} aria-hidden className="transition-transform group-active:translate-x-1 rtl:hidden" />
      <ArrowLeft size={18} aria-hidden className="transition-transform group-active:-translate-x-1 ltr:hidden" />
    </>
  );
}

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
          className={`${inputClass} h-12 text-start text-base`}
        />
        {sendState.error && (
          <p id="email-error" role="alert" className="text-sm text-danger">
            {sendState.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={sending} className={buttonClass}>
        {sending ? t.sending : t.sendCode}
        {!sending && <Forward />}
      </button>
    </form>
  );
}

function CodeStep({ email, t }: { email: string; t: Dict["auth"] }) {
  const [state, action, checking] = useActionState(checkCode, { step: "code", email });
  const [before, after] = t.codeHint.split("{email}");

  // The header changes shape for this step (globals.css, "Login").
  useEffect(() => {
    document.documentElement.dataset.loginStep = "code";
    return () => {
      delete document.documentElement.dataset.loginStep;
    };
  }, []);

  return (
    <form action={action} className="rise space-y-4" noValidate>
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
          className={`${inputClass} h-14 text-center text-2xl font-bold tracking-[0.5em]`}
        />
        {state.error && (
          <p id="code-error" role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={checking} className={buttonClass}>
        {checking ? t.checking : t.enter}
        {!checking && <Forward />}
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
