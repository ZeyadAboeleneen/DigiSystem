"use client";

import { useActionState } from "react";
import { checkCode, sendCode, type LoginState } from "./actions";

const initial: LoginState = { step: "email", email: "" };

export function LoginForm() {
  const [sendState, sendAction, sending] = useActionState(sendCode, initial);
  if (sendState.step === "code") {
    return (
      <CodeStep key={sendState.email} email={sendState.email} onBack={() => location.reload()} />
    );
  }

  return (
    <form action={sendAction} className="space-y-4" noValidate>
      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm font-semibold">
          الإيميل
        </label>
        <p id="email-hint" className="text-xs text-muted">
          هيوصلك عليه كود من 6 أرقام.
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
          className="h-14 w-full rounded-2xl border border-line bg-surface-2 px-4 text-left text-base text-paper placeholder:text-muted/60 focus:border-blue-tint focus:outline-none"
        />
        {sendState.error && (
          <p id="email-error" role="alert" className="text-sm text-danger">
            {sendState.error}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={sending}
        className="h-14 w-full rounded-2xl bg-green text-base font-bold text-navy transition active:scale-[0.98] disabled:opacity-60"
      >
        {sending ? "بنبعت الكود…" : "ابعتلي كود الدخول"}
      </button>
    </form>
  );
}

function CodeStep({ email, onBack }: { email: string; onBack: () => void }) {
  const [state, action, checking] = useActionState(checkCode, { step: "code", email });

  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-2">
        <label htmlFor="code" className="block text-sm font-semibold">
          كود الدخول
        </label>
        <p id="code-hint" className="text-xs text-muted">
          بعتنا 6 أرقام على <span dir="ltr" className="text-paper">{email}</span> — صالحين 10 دقايق.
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
          className="h-16 w-full rounded-2xl border border-line bg-surface-2 px-4 text-center text-3xl font-bold tracking-[0.5em] text-paper placeholder:text-muted/40 focus:border-blue-tint focus:outline-none"
        />
        {state.error && (
          <p id="code-error" role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={checking}
        className="h-14 w-full rounded-2xl bg-green text-base font-bold text-navy transition active:scale-[0.98] disabled:opacity-60"
      >
        {checking ? "بنتأكد…" : "ادخل"}
      </button>
      <button
        type="button"
        onClick={onBack}
        className="h-12 w-full rounded-2xl text-sm font-semibold text-blue-tint"
      >
        غيّر الإيميل أو اطلب كود جديد
      </button>
    </form>
  );
}
