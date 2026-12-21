import Link from "next/link";
import { getDict } from "@/lib/i18n";

export default async function NotFound() {
  const t = (await getDict()).notFound;
  return (
    <main className="dot-grid flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-bold text-blue-tint">404</p>
      <h1 className="text-xl font-bold">{t.title}</h1>
      <p className="max-w-xs text-sm text-muted">{t.body}</p>
      <Link href="/" className="mt-2 flex h-12 items-center rounded-2xl bg-green px-6 font-bold text-navy">
        {t.home}
      </Link>
    </main>
  );
}
