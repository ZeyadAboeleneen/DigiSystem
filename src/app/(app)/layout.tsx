import { BottomNav } from "@/components/bottom-nav";
import { requirePartner } from "@/lib/auth";

// Every page under (app) requires a valid session (spec §9: no public pages).
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requirePartner();

  return (
    <div className="mx-auto min-h-dvh max-w-lg pt-safe">
      <main className="pb-28">{children}</main>
      <BottomNav />
    </div>
  );
}
