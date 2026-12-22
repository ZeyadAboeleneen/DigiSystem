import Link from "next/link";
import { getDict } from "@/lib/i18n";
import { NodeNetwork } from "@/components/brand-art";

export default async function NotFound() {
  const t = (await getDict()).notFound;
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center">
      <div className="app-backdrop" aria-hidden />
      <NodeNetwork className="absolute -end-16 top-8 -z-10 w-80 opacity-40" />
      <p className="bg-linear-to-r from-blue-tint to-green-tint bg-clip-text text-7xl font-bold tracking-tight text-transparent">404</p>
      <h1 className="text-xl font-bold">{t.title}</h1>
      <p className="max-w-xs text-sm text-muted">{t.body}</p>
      <Link href="/" className="mt-2 flex h-12 items-center rounded-2xl bg-green px-6 font-bold text-navy shadow-[0_10px_28px_-12px_rgb(27_165_86/0.8)] transition active:scale-[0.97]">
        {t.home}
      </Link>
    </main>
  );
}
