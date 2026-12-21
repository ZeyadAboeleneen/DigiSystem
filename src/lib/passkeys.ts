"use server";

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { createSession, requirePartner, sign } from "@/lib/auth";
import { db } from "@/lib/db";

// Passkeys (spec §9): offered after a code login, one per device, which gives Face ID on iOS.
// The challenge lives in a signed, httpOnly cookie for 5 minutes, so nothing extra is stored.
// The relying party is APP_URL's host: passkeys only work on that exact domain (or localhost).

const CHALLENGE_COOKIE = "dos_webauthn";
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
type Purpose = "register" | "login";

function relyingParty() {
  const url = new URL(process.env.APP_URL || "http://localhost:3000");
  return { rpID: url.hostname, origin: url.origin };
}

async function keepChallenge(purpose: Purpose, challenge: string) {
  const exp = Date.now() + CHALLENGE_TTL_MS;
  const body = `${purpose}.${challenge}.${exp}`;
  (await cookies()).set(CHALLENGE_COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: CHALLENGE_TTL_MS / 1000,
  });
}

/** The challenge issued for this purpose, once: the cookie is removed as it is read. */
async function takeChallenge(purpose: Purpose) {
  const jar = await cookies();
  const raw = jar.get(CHALLENGE_COOKIE)?.value;
  jar.delete(CHALLENGE_COOKIE);
  if (!raw) return null;
  const [p, challenge, exp, mac] = raw.split(".");
  if (!p || !challenge || !exp || !mac) return null;
  const expected = Buffer.from(sign(`${p}.${challenge}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (p !== purpose || Number(exp) < Date.now()) return null;
  return challenge;
}

/** A short name for the device, from its user agent ("iPhone", "Mac", "Windows"…). */
async function deviceName() {
  const ua = (await headers()).get("user-agent") ?? "";
  for (const [re, name] of [
    [/iPhone/, "iPhone"],
    [/iPad/, "iPad"],
    [/Android/, "Android"],
    [/Macintosh/, "Mac"],
    [/Windows/, "Windows"],
    [/Linux/, "Linux"],
  ] as const)
    if (re.test(ua)) return name;
  return null;
}

// ───────── add a passkey (signed in) ─────────

export async function passkeyRegisterOptions(): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const me = await requirePartner();
  const { rpID } = relyingParty();
  const existing = await db.passkey.findMany({ where: { partnerId: me.id }, select: { credentialId: true, transports: true } });
  const options = await generateRegistrationOptions({
    rpName: "Digitiva OS",
    rpID,
    userName: me.email,
    userDisplayName: me.name,
    userID: new TextEncoder().encode(me.id),
    attestationType: "none",
    excludeCredentials: existing.map((k) => ({ id: k.credentialId, transports: k.transports })),
    // Discoverable, so sign-in needs no email; user verification is Face ID / Touch ID / the device PIN.
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await keepChallenge("register", options.challenge);
  return options;
}

export async function passkeyRegister(response: RegistrationResponseJSON): Promise<{ ok: boolean }> {
  const me = await requirePartner();
  const challenge = await takeChallenge("register");
  if (!challenge) return { ok: false };
  const { rpID, origin } = relyingParty();
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!result.verified) return { ok: false };
    const c = result.registrationInfo.credential;
    await db.passkey.create({
      data: {
        partnerId: me.id,
        credentialId: c.id,
        publicKey: Buffer.from(c.publicKey),
        counter: BigInt(c.counter),
        transports: c.transports ?? [],
        deviceName: await deviceName(),
      },
    });
  } catch (e) {
    console.error("passkey registration failed", e);
    return { ok: false };
  }
  revalidatePath("/settings/passkeys");
  return { ok: true };
}

export async function removePasskey(id: string) {
  const me = await requirePartner();
  await db.passkey.deleteMany({ where: { id, partnerId: me.id } });
  revalidatePath("/settings/passkeys");
}

// ───────── sign in with a passkey ─────────

export async function passkeyLoginOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const { rpID } = relyingParty();
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await keepChallenge("login", options.challenge);
  return options;
}

export async function passkeyLogin(response: AuthenticationResponseJSON): Promise<{ ok: boolean }> {
  const challenge = await takeChallenge("login");
  if (!challenge) return { ok: false };
  const key = await db.passkey.findUnique({ where: { credentialId: response.id }, include: { partner: true } });
  if (!key || (key.partner.activeTo && key.partner.activeTo <= new Date())) return { ok: false };
  const { rpID, origin } = relyingParty();
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: key.credentialId,
        publicKey: new Uint8Array(key.publicKey),
        counter: Number(key.counter),
        transports: key.transports,
      },
    });
    if (!result.verified) return { ok: false };
    await db.passkey.update({ where: { id: key.id }, data: { counter: BigInt(result.authenticationInfo.newCounter) } });
  } catch (e) {
    console.error("passkey sign-in failed", e);
    return { ok: false };
  }
  await createSession(key.partnerId);
  return { ok: true };
}
