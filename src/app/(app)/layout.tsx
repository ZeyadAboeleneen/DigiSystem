import { BottomNav } from "@/components/bottom-nav";
import { Intro } from "@/components/intro";
import { requirePartner } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

// Every page under (app) requires a valid session (spec §9: no public pages).
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requirePartner();
  const t = await getDict();

  return (
    <div className="mx-auto min-h-dvh max-w-lg pt-safe">
      <div className="app-backdrop" aria-hidden />
      <Intro />
      {/* Room for the floating tab bar (16px gap + 58px bar) and the phone's home indicator. */}
      <main className="pb-[calc(6.5rem+env(safe-area-inset-bottom))]">{children}</main>
      <BottomNav labels={t.nav} />
    </div>
  );
}
