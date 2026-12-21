import Link from "next/link";

export default function NotFound() {
  return (
    <main className="dot-grid flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-bold text-blue-tint">404</p>
      <h1 className="text-xl font-bold">الصفحة دي مش موجودة</h1>
      <p className="max-w-xs text-sm text-muted">يمكن اللينك غلط، أو الحاجة دي اتمسحت.</p>
      <Link href="/" className="mt-2 flex h-12 items-center rounded-2xl bg-green px-6 font-bold text-navy">
        ارجع للرئيسية
      </Link>
    </main>
  );
}
