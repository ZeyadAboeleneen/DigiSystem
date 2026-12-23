import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, RefreshCw, Send } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { SignedUpload } from "@/components/signed-upload";
import { Badge, Card, Notice, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { markContractSent, regenerateContractPdf, uploadSignedContract } from "@/lib/doc-actions";
import { fmt, formatDate, todayCairo } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { chromiumPath } from "@/lib/pdf";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const c = await db.contract.findUnique({ where: { id: (await params).id }, select: { title: true } }).catch(() => null);
  return { title: c?.title ?? "—" };
}

export default async function ContractPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  await requirePartner();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const c = t.contracts;
  const contract = await db.contract
    .findUnique({ where: { id }, include: { client: { select: { id: true, name: true } }, engagement: { select: { title: true } }, template: { select: { name: true } } } })
    .catch(() => null);
  if (!contract) notFound();
  const pdfHref = contract.fileUrl ? `/api/files/${contract.fileUrl}` : `/api/pdf/contract/${id}`;

  return (
    <>
      <PageHeader title={contract.title} back={{ href: `/clients/${contract.client.id}?tab=docs`, label: contract.client.name }} />
      <div className="space-y-4 px-5">
        {sp.done === "signed" && <Notice>{c.signedDone}</Notice>}

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-sm">
              <Link href={`/clients/${contract.client.id}?tab=docs`} className="font-semibold text-blue-tint">
                {contract.client.name}
              </Link>
              {contract.engagement && <span className="text-muted"> · {contract.engagement.title}</span>}
              {contract.template && (
                <p dir="auto" className="text-xs text-muted">
                  {contract.template.name}
                </p>
              )}
              <p className="mt-2 text-xs text-muted">
                {fmt(c.created, { date: formatDate(contract.occurredOn, lang) })}
                {contract.sentAt && ` · ${fmt(c.sentOn, { date: formatDate(contract.sentAt, lang) })}`}
                {contract.signedAt && ` · ${fmt(c.signedOn, { date: formatDate(contract.signedAt, lang) })}`}
              </p>
            </div>
            <Badge tone={contract.status === "signed" ? "good" : contract.status === "sent" ? "info" : "neutral"}>{c.status[contract.status]}</Badge>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <SecondaryLink href={pdfHref} external>
              <FileText size={16} aria-hidden />
              {c.pdf}
            </SecondaryLink>
            {contract.signedFileUrl && (
              <SecondaryLink href={`/api/files/${contract.signedFileUrl}`} external>
                <FileText size={16} aria-hidden />
                {c.openSigned}
              </SecondaryLink>
            )}
            {contract.status === "draft" && (
              <form action={markContractSent.bind(null, id)}>
                <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold">
                  <Send size={16} aria-hidden />
                  {c.markSent}
                </button>
              </form>
            )}
          </div>
          {!contract.fileUrl && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-muted">{c.noPdf}</p>
              {chromiumPath() && (
                <form action={regenerateContractPdf.bind(null, id)}>
                  <button type="submit" className="flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-blue-tint">
                    <RefreshCw size={14} aria-hidden />
                    {c.regenerate}
                  </button>
                </form>
              )}
            </div>
          )}
        </Card>

        {contract.status !== "signed" && (
          <Card>
            <SectionTitle>{c.upload}</SectionTitle>
            <SignedUpload
              action={uploadSignedContract.bind(null, id)}
              today={todayCairo()}
              labels={{ signedAt: c.signedAt, file: c.file, fileHint: c.fileHint, submit: c.upload, saving: t.app.saving }}
            />
          </Card>
        )}
      </div>
    </>
  );
}
