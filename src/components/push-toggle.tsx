"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/notify-actions";

// Turns Web Push on for this device (spec §4.15). On an iPhone this only works from the
// installed app (Add to Home Screen, iOS 16.4+), and the tap must come from the user.

type Labels = {
  on: string;
  off: string;
  turnOn: string;
  turnOff: string;
  test: string;
  testSent: string;
  unsupported: string;
  installFirst: string;
  denied: string;
  notConfigured: string;
  working: string;
};

type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushToggle({ vapidKey, labels }: { vapidKey: string; labels: Labels }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone Safari outside the installed app has no PushManager.
        const ios = /iphone|ipad/i.test(navigator.userAgent);
        const standalone = window.matchMedia("(display-mode: standalone)").matches;
        setState(ios && !standalone ? "install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) }));
      const res = await savePushSubscription(sub.toJSON());
      setState(res.ok ? "on" : "off");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setNote(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      await sendTestPush();
      setNote(labels.testSent);
    } finally {
      setBusy(false);
    }
  }

  if (!vapidKey) return <p className="text-sm text-muted">{labels.notConfigured}</p>;
  if (state === "loading") return <p className="text-sm text-muted">…</p>;
  if (state === "unsupported") return <p className="text-sm text-muted">{labels.unsupported}</p>;
  if (state === "install") return <p className="text-sm text-muted">{labels.installFirst}</p>;
  if (state === "denied") return <p className="text-sm text-warn">{labels.denied}</p>;

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm">
        {state === "on" ? <Bell size={16} aria-hidden className="text-green-tint" /> : <BellOff size={16} aria-hidden className="text-muted" />}
        {state === "on" ? labels.on : labels.off}
      </p>
      <div className="flex flex-wrap gap-2">
        {state === "off" ? (
          <button
            type="button"
            onClick={turnOn}
            disabled={busy}
            className="flex h-11 items-center gap-2 rounded-full bg-green px-4 text-sm font-bold text-navy disabled:opacity-60"
          >
            <Bell size={16} aria-hidden />
            {busy ? labels.working : labels.turnOn}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={test}
              disabled={busy}
              className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold disabled:opacity-60"
            >
              {labels.test}
            </button>
            <button
              type="button"
              onClick={turnOff}
              disabled={busy}
              className="flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted disabled:opacity-60"
            >
              <BellOff size={16} aria-hidden />
              {labels.turnOff}
            </button>
          </>
        )}
      </div>
      {note && (
        <p role="status" className="text-xs text-green-tint">
          {note}
        </p>
      )}
    </div>
  );
}
