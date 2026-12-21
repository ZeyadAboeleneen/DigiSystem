import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { AddPasskey, RemovePasskey } from "@/components/passkey-buttons";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmt, formatMoment } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.passkeys.title };
}

// Passkeys on this partner's devices (spec §9). Each one is a device that can sign in with Face ID.
export default async function PasskeysPage() {
  const me = await requirePartner();
  const { t, lang } = await getI18n();
  const p = t.passkeys;
  const keys = await db.passkey.findMany({ where: { partnerId: me.id }, orderBy: { createdAt: "desc" } });

  return (
    <>
      <PageHeader title={p.title} back={{ href: "/settings", label: t.settings.title }} />
      <div className="space-y-4 px-5">
        <p className="text-sm text-muted">{p.intro}</p>
        <AddPasskey labels={{ add: p.add, adding: p.adding, added: p.added, addFailed: p.addFailed, unsupported: p.unsupported }} />
        <Card>
          {keys.length === 0 ? (
            <Empty title={p.empty} hint={p.emptyHint} />
          ) : (
            <ul className="divide-y divide-line">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="flex items-center gap-3">
                    <KeyRound size={18} aria-hidden className="text-blue-tint" />
                    <span>
                      <span className="block font-semibold">{k.deviceName ?? p.unknownDevice}</span>
                      <span className="block text-xs text-muted">{fmt(p.addedOn, { date: formatMoment(k.createdAt, lang) })}</span>
                    </span>
                  </span>
                  <RemovePasskey id={k.id} label={p.remove} confirmText={p.removeConfirm} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <p className="text-xs text-muted">{p.domainNote}</p>
      </div>
    </>
  );
}
