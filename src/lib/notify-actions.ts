"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { runDailyJob } from "@/lib/daily-job";
import { db } from "@/lib/db";
import { getLang } from "@/lib/i18n";
import { pushTest } from "@/lib/push";

export async function markAllRead() {
  await requirePartner();
  await db.notification.updateMany({ where: { readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  redirect("/notifications");
}

/** Open one: mark it read and go where it points. */
export async function openNotification(id: string) {
  await requirePartner();
  const n = await db.notification.update({ where: { id }, data: { readAt: new Date() } }).catch(() => null);
  revalidatePath("/", "layout");
  const href = n?.href && n.href.startsWith("/") && !n.href.startsWith("//") ? n.href : "/notifications";
  redirect(href);
}

/** Run the daily check now (it is safe to repeat: nothing is created twice). */
export async function runCheckNow() {
  await requirePartner();
  const r = await runDailyJob();
  revalidatePath("/", "layout");
  redirect(`/notifications?checked=${r.created}`);
}

// ───────── Web Push subscriptions (called from the browser) ─────────

type SubJson = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function savePushSubscription(sub: SubJson) {
  const me = await requirePartner();
  if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys.auth) return { ok: false };
  const lang = await getLang();
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const keys = { p256dh: sub.keys.p256dh, auth: sub.keys.auth };
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: { partnerId: me.id, keys, lang, userAgent },
    create: { partnerId: me.id, endpoint: sub.endpoint, keys, lang, userAgent },
  });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const me = await requirePartner();
  await db.pushSubscription.deleteMany({ where: { endpoint, partnerId: me.id } });
  return { ok: true };
}

export async function sendTestPush() {
  const me = await requirePartner();
  return pushTest(me.id);
}
