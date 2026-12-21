import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentPartner } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { PasskeyLogin } from "@/components/passkey-buttons";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).auth.title };
}

export default async function LoginPage() {
  if (await getCurrentPartner()) redirect("/");
  const dict = await getDict();
  const t = dict.auth;
  const pk = dict.passkeys;

  return (
    <main className="dot-grid flex min-h-dvh flex-col items-center justify-center px-6 pt-safe pb-safe">
      <div className="w-full max-w-sm">
        <Image
          src="/brand/logo-on-dark.webp"
          alt="Digitiva"
          width={480}
          height={158}
          priority
          className="mx-auto mb-10 h-auto w-48"
        />
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-2xl shadow-black/30">
          <h1 className="mb-1 text-xl font-bold">{t.welcome}</h1>
          <p className="mb-6 text-sm text-muted">{t.intro}</p>
          <PasskeyLogin labels={{ signIn: pk.signIn, signingIn: pk.signingIn, or: pk.or, loginFailed: pk.loginFailed }} />
          <LoginForm t={t} />
        </div>
      </div>
    </main>
  );
}
