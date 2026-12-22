import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentPartner } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { PasskeyLogin } from "@/components/passkey-buttons";
import { Intro } from "@/components/intro";
import { NodeNetwork, Waves } from "@/components/brand-art";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).auth.title };
}

const at = (i: number) => ({ "--i": i }) as CSSProperties;

export default async function LoginPage() {
  if (await getCurrentPartner()) redirect("/");
  const dict = await getDict();
  const t = dict.auth;
  const pk = dict.passkeys;

  return (
    <main className="flex min-h-dvh flex-col">
      <Intro />

      {/* Header: the blue–green gradient field with the node network, ending in flowing waves. */}
      <div className="login-hero relative shrink-0 overflow-hidden bg-linear-to-br from-navy via-blue to-green">
        <div className="dot-grid absolute inset-0 opacity-60" aria-hidden />
        <NodeNetwork className="absolute -end-10 top-10 w-[78%] max-w-md opacity-70" delay="calc(var(--intro-delay) + 0.2s)" />
        <div className="relative mx-auto max-w-sm px-6 pt-safe">
          <Image
            src="/brand/logo-on-dark.webp"
            alt="Digitiva"
            width={480}
            height={158}
            priority
            data-intro-target
            className="mt-6 h-auto w-34"
          />
        </div>
        <Waves className="absolute inset-x-0 -bottom-px h-28" />
      </div>

      <div className="relative mx-auto w-full max-w-sm flex-1 px-6 pb-safe">
        <h1 className="rise text-2xl font-bold tracking-tight" style={at(0)}>
          {t.welcome}
        </h1>
        <p className="rise mt-1.5 mb-6 text-sm text-muted" style={at(1)}>
          {t.intro}
        </p>
        <div className="rise" style={at(2)}>
          <PasskeyLogin labels={{ signIn: pk.signIn, signingIn: pk.signingIn, or: pk.or, loginFailed: pk.loginFailed }} />
        </div>
        <div className="rise pb-10" style={at(3)}>
          <LoginForm t={t} />
        </div>
      </div>
    </main>
  );
}
