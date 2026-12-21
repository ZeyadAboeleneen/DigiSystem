import type { Dict } from "@/i18n/en";
import { fmt, formatDate, parseDay, type Lang } from "@/lib/format";
import { undoRenew } from "@/lib/actions";
import { Notice } from "@/components/ui";

/** Shown after "mark renewed", with Undo instead of an "are you sure?" dialog. */
export function RenewedNotice({
  renewalId,
  next,
  back,
  t,
  lang,
}: {
  renewalId?: string;
  next?: string;
  back: string;
  t: Dict;
  lang: Lang;
}) {
  if (!renewalId || !next || !/^\d{4}-\d{2}-\d{2}$/.test(next)) return null;
  return (
    <Notice
      action={
        <form action={undoRenew.bind(null, renewalId, back)}>
          <button type="submit" className="h-9 rounded-full px-3 text-sm font-bold text-blue-tint">
            {t.renewals.undoRenewed}
          </button>
        </form>
      }
    >
      {fmt(t.renewals.renewedDone, { date: formatDate(parseDay(next), lang) })}
    </Notice>
  );
}
