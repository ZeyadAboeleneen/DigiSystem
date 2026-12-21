// The secret the in-process scheduler (and any outside cron) sends to /api/cron/daily.
// CRON_SECRET when set; otherwise derived from AUTH_SECRET so nothing extra has to be configured.
// No server-only import: instrumentation.ts uses this too.
import { createHmac, timingSafeEqual } from "node:crypto";

export function cronSecret() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const auth = process.env.AUTH_SECRET;
  if (!auth) return null;
  return createHmac("sha256", auth).update("digitiva-os:cron").digest("hex");
}

export function cronAuthorized(header: string | null) {
  const secret = cronSecret();
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** 09:00 or later in Cairo, and today's run hasn't happened (checked by the route). */
export function cairoHour() {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hour12: false }).format(new Date()));
}
