import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { sendLoginCode } from "@/lib/mail";

// Spec §9: 6-digit email code, 10 minutes, 5 attempts, rate-limited; 90-day sliding session.
export const SESSION_COOKIE = "dos_session";
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_CODES_PER_EMAIL = 5;
const MAX_CODES_PER_IP = 20;
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const SESSION_SLIDE_MS = 24 * 60 * 60 * 1000;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return s;
}

/** Signs short-lived values (WebAuthn challenges) with AUTH_SECRET. */
export function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function hashCode(email: string, code: string) {
  return createHmac("sha256", secret()).update(`${email}:${code}`).digest("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export type RequestCodeResult = { ok: true } | { ok: false; reason: "rate_limited" | "mail_failed" };

/**
 * Sends a code if the email belongs to an active partner.
 * Unknown emails get the same `ok` answer, so the form never reveals who can log in.
 */
export async function requestLoginCode(rawEmail: string): Promise<RequestCodeResult> {
  const email = normalizeEmail(rawEmail);
  const ip = await clientIp();
  const since = new Date(Date.now() - RATE_WINDOW_MS);

  const [byEmail, byIp] = await Promise.all([
    db.authCode.count({ where: { email, createdAt: { gte: since } } }),
    ip ? db.authCode.count({ where: { ip, createdAt: { gte: since } } }) : 0,
  ]);
  if (byEmail >= MAX_CODES_PER_EMAIL || byIp >= MAX_CODES_PER_IP) {
    return { ok: false, reason: "rate_limited" };
  }

  const partner = await db.partner.findUnique({ where: { email } });
  const active = partner && (!partner.activeTo || partner.activeTo > new Date());

  // Record the attempt either way, so probing unknown emails is rate-limited too.
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.authCode.create({
    data: {
      email,
      ip,
      codeHash: active ? hashCode(email, code) : "unknown-email",
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
  });
  if (active) {
    try {
      await sendLoginCode(email, code);
    } catch (err) {
      // SMTP missing or down: say so on the page instead of crashing it. The details go to the server log.
      console.error("[auth] could not send the login code:", err);
      return { ok: false, reason: "mail_failed" };
    }
  }
  return { ok: true };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "invalid" | "expired" | "too_many" };

/** Checks the latest unused code for this email. `subject` is what the code was hashed with; the caller marks it used. */
async function checkCode(email: string, subject: string, code: string): Promise<{ ok: true; id: string } | Extract<VerifyResult, { ok: false }>> {
  const record = await db.authCode.findFirst({
    where: { email, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.codeHash === "unknown-email") return { ok: false, reason: "invalid" };
  if (record.expiresAt < new Date()) return { ok: false, reason: "expired" };
  if (record.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "too_many" };

  const expected = Buffer.from(record.codeHash, "hex");
  const given = Buffer.from(hashCode(subject, code.trim()), "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await db.authCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, reason: record.attempts + 1 >= MAX_ATTEMPTS ? "too_many" : "invalid" };
  }
  return { ok: true, id: record.id };
}

export async function verifyLoginCode(rawEmail: string, code: string): Promise<VerifyResult> {
  const email = normalizeEmail(rawEmail);
  const checked = await checkCode(email, email, code);
  if (!checked.ok) return checked;

  const partner = await db.partner.findUnique({ where: { email } });
  if (!partner) return { ok: false, reason: "invalid" };

  await db.authCode.update({ where: { id: checked.id }, data: { usedAt: new Date() } });
  await createSession(partner.id);
  return { ok: true };
}

// Changing your own sign-in email: the code goes to the new address, so a typo can't lock anyone out.
// The code is tied to the partner who asked, so it can't sign anyone in or be used by someone else.
const changeSubject = (partnerId: string, email: string) => `change:${partnerId}:${email}`;

export async function requestEmailChange(
  me: { id: string },
  rawEmail: string,
): Promise<{ ok: true } | { ok: false; reason: "taken" | "rate_limited" | "mail_failed" }> {
  const email = normalizeEmail(rawEmail);
  if (await db.partner.findUnique({ where: { email } })) return { ok: false, reason: "taken" };
  const ip = await clientIp();
  const since = new Date(Date.now() - RATE_WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([
    db.authCode.count({ where: { email, createdAt: { gte: since } } }),
    ip ? db.authCode.count({ where: { ip, createdAt: { gte: since } } }) : 0,
  ]);
  if (byEmail >= MAX_CODES_PER_EMAIL || byIp >= MAX_CODES_PER_IP) return { ok: false, reason: "rate_limited" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.authCode.create({
    data: { email, ip, codeHash: hashCode(changeSubject(me.id, email), code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  });
  try {
    await sendLoginCode(email, code);
  } catch (err) {
    console.error("[auth] could not send the email-change code:", err);
    return { ok: false, reason: "mail_failed" };
  }
  return { ok: true };
}

export async function confirmEmailChange(
  me: { id: string },
  rawEmail: string,
  code: string,
): Promise<{ ok: true; email: string } | { ok: false; reason: "invalid" | "expired" | "too_many" | "taken" }> {
  const email = normalizeEmail(rawEmail);
  const checked = await checkCode(email, changeSubject(me.id, email), code);
  if (!checked.ok) return checked;
  if (await db.partner.findUnique({ where: { email } })) return { ok: false, reason: "taken" };
  await db.$transaction([
    db.authCode.update({ where: { id: checked.id }, data: { usedAt: new Date() } }),
    db.partner.update({ where: { id: me.id }, data: { email } }),
  ]);
  return { ok: true, email };
}

/** Starts a 90-day session on this device (after an email code or a passkey). */
export async function createSession(partnerId: string) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      partnerId,
      tokenHash: hashToken(token),
      userAgent: h.get("user-agent")?.slice(0, 300),
      expiresAt,
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** The logged-in partner, or null. Cached per request. */
export const getCurrentPartner = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { partner: true },
  });
  if (!session || session.expiresAt < new Date()) return null;

  // Sliding expiry: extend at most once a day.
  if (Date.now() - session.lastSeenAt.getTime() > SESSION_SLIDE_MS) {
    await db.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
    });
  }
  return session.partner;
});

/** Use at the top of every protected page or action. */
export async function requirePartner() {
  const partner = await getCurrentPartner();
  if (!partner) redirect("/login");
  return partner;
}

/** How many other devices this partner is signed in on. */
export async function otherSessions(partnerId: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return db.session.count({ where: { partnerId, expiresAt: { gt: new Date() }, ...(token ? { tokenHash: { not: hashToken(token) } } : {}) } });
}

/** Signs the partner out everywhere except this device (spec §9): for a lost or sold phone. */
export async function destroyOtherSessions(partnerId: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { partnerId, tokenHash: { not: hashToken(token) } } });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}
