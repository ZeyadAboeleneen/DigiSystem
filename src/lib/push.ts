import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { db } from "@/lib/db";
import { notificationText } from "@/lib/notify-text";

// Web Push (spec §4.15) over VAPID. Works on an iPhone only once the PWA is installed
// (iOS 16.4+) and the partner has allowed notifications from inside the app.

let configured: boolean | null = null;

export function vapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY ?? "";
}

function configure() {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    configured = false;
    return false;
  }
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:digitivaa@gmail.com", pub, priv);
  configured = true;
  return true;
}

export const pushEnabled = () => configure();

type Payload = { title: string; body: string; href: string; tag: string };

async function sendTo(sub: { id: string; endpoint: string; keys: unknown }, payload: Payload) {
  const keys = sub.keys as { p256dh: string; auth: string };
  try {
    await sendNotification({ endpoint: sub.endpoint, keys }, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    // Gone or unknown: the phone dropped this subscription, so forget it.
    if (status === 404 || status === 410) await db.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
    else console.error("push failed", status ?? e);
    return false;
  }
}

/** Push every notification not pushed yet to every subscribed device, in that device's language. */
export async function pushPending() {
  if (!configure()) return { sent: 0, skipped: "no_vapid" as const };
  const [pending, subs] = await Promise.all([
    db.notification.findMany({ where: { pushedAt: null }, orderBy: { createdAt: "asc" }, take: 50 }),
    db.pushSubscription.findMany(),
  ]);
  let sent = 0;
  for (const n of pending) {
    for (const sub of subs) {
      const t = sub.lang === "ar" ? ar : en;
      const text = notificationText(n, t, sub.lang === "ar" ? "ar" : "en");
      if (await sendTo(sub, { ...text, href: n.href ?? "/notifications", tag: n.id })) sent++;
    }
    await db.notification.update({ where: { id: n.id }, data: { pushedAt: new Date() } });
  }
  return { sent };
}

/** A test push to one partner's devices, so they can see it works. */
export async function pushTest(partnerId: string) {
  if (!configure()) return { sent: 0 };
  const subs = await db.pushSubscription.findMany({ where: { partnerId } });
  let sent = 0;
  for (const sub of subs) {
    const t = sub.lang === "ar" ? ar : en;
    if (await sendTo(sub, { title: t.notifications.testTitle, body: t.notifications.testBody, href: "/notifications", tag: "test" })) sent++;
  }
  return { sent };
}
