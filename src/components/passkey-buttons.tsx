"use client";

import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, ScanFace } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { passkeyLogin, passkeyLoginOptions, passkeyRegister, passkeyRegisterOptions, removePasskey } from "@/lib/passkeys";

// This device has a passkey (or said "not now"): stop offering. Only a hint; the server decides.
const DEVICE_FLAG = "dos-passkey";

async function register() {
  const optionsJSON = await passkeyRegisterOptions();
  const response = await startRegistration({ optionsJSON });
  return (await passkeyRegister(response)).ok;
}

/** Login screen: "Sign in with Face ID", shown only where the browser can do it. */
export function PasskeyLogin({ labels }: { labels: { signIn: string; signingIn: string; or: string; loginFailed: string } }) {
  const router = useRouter();
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  if (!supported) return null;

  const signIn = () =>
    start(async () => {
      setError(false);
      try {
        const optionsJSON = await passkeyLoginOptions();
        const response = await startAuthentication({ optionsJSON });
        if ((await passkeyLogin(response)).ok) {
          localStorage.setItem(DEVICE_FLAG, "1");
          router.replace("/");
          router.refresh();
          return;
        }
      } catch {
        // Cancelled, or no passkey for this site on the device.
      }
      setError(true);
    });

  return (
    <div className="mb-5 space-y-3">
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-blue/60 bg-blue/15 text-[15px] font-bold transition active:scale-[0.98] disabled:opacity-60"
      >
        <ScanFace size={22} aria-hidden />
        {pending ? labels.signingIn : labels.signIn}
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {labels.loginFailed}
        </p>
      )}
      <p className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-linear-to-r before:from-transparent before:to-line after:h-px after:flex-1 after:bg-linear-to-l after:from-transparent after:to-line">
        {labels.or}
      </p>
    </div>
  );
}

/** Home, after a code login: offer Face ID once per device. */
export function PasskeyOffer({
  labels,
}: {
  labels: { offerTitle: string; offerText: string; turnOn: string; notNow: string; added: string; addFailed: string; adding: string };
}) {
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const [pending, start] = useTransition();
  useEffect(() => {
    if (localStorage.getItem(DEVICE_FLAG)) return;
    platformAuthenticatorIsAvailable().then(setShow, () => setShow(false));
  }, []);
  if (!show) return null;

  const dismiss = () => {
    localStorage.setItem(DEVICE_FLAG, "dismissed");
    setShow(false);
  };
  const turnOn = () =>
    start(async () => {
      try {
        if (await register()) {
          localStorage.setItem(DEVICE_FLAG, "1");
          setState("done");
          return;
        }
      } catch {}
      setState("failed");
    });

  if (state === "done")
    return (
      <p role="status" className="rounded-2xl border border-green/40 bg-green/10 px-4 py-3 text-sm">
        {labels.added}
      </p>
    );
  return (
    <section className="rounded-2xl border border-blue/40 bg-blue/10 p-3.5">
      <div className="flex items-start gap-3">
        <ScanFace size={22} className="mt-0.5 shrink-0 text-blue-tint" aria-hidden />
        <div className="flex-1">
          <h2 className="text-sm font-bold">{labels.offerTitle}</h2>
          <p className="mt-0.5 text-xs text-muted">{labels.offerText}</p>
          {state === "failed" && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {labels.addFailed}
            </p>
          )}
          <div className="mt-2.5 flex gap-1">
            <button type="button" onClick={turnOn} disabled={pending} className="h-9 rounded-full bg-paper px-3.5 text-[13px] font-bold text-navy disabled:opacity-60">
              {pending ? labels.adding : labels.turnOn}
            </button>
            <button type="button" onClick={dismiss} className="h-9 rounded-full px-3 text-[13px] font-semibold text-muted">
              {labels.notNow}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Settings → Passkeys: add this device. */
export function AddPasskey({ labels }: { labels: { add: string; adding: string; added: string; addFailed: string; unsupported: string } }) {
  const router = useRouter();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const [pending, start] = useTransition();
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  if (supported === false) return <p className="text-sm text-muted">{labels.unsupported}</p>;

  const add = () =>
    start(async () => {
      setState("idle");
      try {
        if (await register()) {
          localStorage.setItem(DEVICE_FLAG, "1");
          setState("done");
          router.refresh();
          return;
        }
      } catch {}
      setState("failed");
    });

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={add}
        disabled={pending || !supported}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-green text-[15px] font-bold text-navy disabled:opacity-60"
      >
        <Fingerprint size={20} aria-hidden />
        {pending ? labels.adding : labels.add}
      </button>
      {state === "done" && <p role="status" className="text-sm text-green">{labels.added}</p>}
      {state === "failed" && <p role="alert" className="text-sm text-danger">{labels.addFailed}</p>}
    </div>
  );
}

/** Settings → Passkeys: remove one, after a confirm. */
export function RemovePasskey({ id, label, confirmText }: { id: string; label: string; confirmText: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => confirm(confirmText) && start(() => removePasskey(id))}
      className="h-9 rounded-full border border-line px-3 text-sm font-semibold text-danger disabled:opacity-60"
    >
      {label}
    </button>
  );
}
