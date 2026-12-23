import "server-only";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { db } from "@/lib/db";
import { TEACHABLE, type DivoTurn, type DivoReply, type Mood, type Teachable } from "@/lib/divo-shared";
import { divoData } from "@/lib/divo-tools";
import { fmt, formatDate, formatMoney, formatMonth, parseDay, todayCairo, type Lang } from "@/lib/format";
import type { Cycle, ENGAGEMENT_SIZES, ENGAGEMENT_TYPES } from "@/lib/schemas";
import { normalizeSearch } from "@/lib/text";

// DIVO without any AI company (spec §4.14): he recognises the usual questions by their words and
// answers from the same read-only tools the model uses. No text ever leaves the server, and a
// question he doesn't recognise gets an honest "I didn't get that", never a guess.

type Me = { id: string };
type Size = (typeof ENGAGEMENT_SIZES)[number];
type Type = (typeof ENGAGEMENT_TYPES)[number];
type Intent = "who" | "thanks" | "hello" | "write" | "mine" | "price" | "owes" | "renewals" | "month" | "servers" | "cash" | "count";

// Every pattern runs on normalizeSearch() text: lower case, ة→ه, ى→ي, أ→ا, ڤ→ف, no punctuation.
// The order matters: the first match wins.
const INTENTS: [Intent, RegExp][] = [
  ["who", /(^| )(انت مين|مين انت|انتا مين|مين ديفو|بتعمل ايه|تعرف تعمل ايه|بتعرف ايه)|\b(who are you|who is divo|what can you do|help)\b/],
  ["write", /^(ممكن |عايز |عايزه |please |can you )*(ت|ا|ن)?(ضيف|سجل|امسح|احذف|الغي|عدل|ادفع|حول|ابعت|add|delete|remove|record|create|pay|send|change|edit|update|cancel) /],
  ["count", /كام (عميل|عملاء|شغلان|شغله|عرض|عروض)|عدد (ال)?(عملاء|شغل|عروض)|\bhow many (clients?|customers?|jobs?|offers?|projects?)\b/],
  ["mine", /حسابي|(^| )(ليا|عليا|لي|علي) (كام|ايه|حاجه|فلوس)|كام (ليا|عليا)|\b(my (account|balance|share)|owes? me|do i owe|am i owed)\b/],
  ["price", /اقترح|تسعير|بكام|سعر|\b(price|quote|suggest|charge for)\b/],
  ["owes", /م(ا)?دفع(ش|وش)|م(ا)? دفع(ش|وش)|مش دافع|لسه علي|عليه|عليها|عليهم|فلوس بر[اه]|متاخر.*(دفع|فلوس|فاتور)|فواتير|\b(owes?|unpaid|outstanding|not paid|haven t paid|hasn t paid|didn t pay|invoices?)\b/],
  ["renewals", /تجديد|يتجدد|تتجدد|هيجدد|اشتراك|دومين|\b(renew(s|al|als|ing)?|subscriptions?|domains?|expir\w*)\b/],
  ["month", /عملنا|كسبنا|دخل|ايراد|مصاريف|مصروف|صرفنا|دفعنا|صافي|ارباح|\b(made|make|earn(ed)?|revenue|income|profit|expenses?|spen[dt]|net)\b/],
  ["servers", /سيرفر|استضاف|\b(servers?|hosting)\b/],
  ["cash", /معانا|معنا|فلوسنا|الخزن|رصيد|محفظ|محافظ|انستا|فودافون|كاش|(عندنا|في) (كام|فلوس)|\b(cash|money|balance|treasury|wallets?|do we have)\b/],
  ["thanks", /شكرا|تسلم|\b(thanks|thank you)\b/],
  ["hello", /^(اهلا|هاي|سلام|السلام|صباح|مساء|ازيك|عامل ايه$|(hi|hello|hey|good (morning|evening))\b)/],
];

/** Words that are part of asking, never part of a client's or a server's name. */
const ASKING = new Set(
  normalizeSearch(
    `مين ايه إيه كام فين امتى إمتى ليه ازاي هل هو هي هم انا إحنا احنا انت يا ديڤو ديفو دفيو في من على عن مع لحد لغاية كل كله كلها حاجة حاجه اللي ده دي دول ال بتاع بتاعة بتاعت عندنا عنده عندها معانا
    لسه مدفعش مدفعوش دفع دفعت دفعوا جاب جابت دافع مش عليه عليها عليهم ليه ليها فلوس الفلوس حساب باقي الباقي وريني وريلي قولي قوليلي هاتلي عايز عايزة اعرف شوف العميل عميل العملاء عملاء شركة الشركة تفاصيل بيانات
    السيرفر سيرفر السيرفرات سيرفرات استضافة الاستضافة تجديد تجديدات التجديد التجديدات بيتجدد هيتجدد يتجدد اشتراك اشتراكات الاشتراك الاشتراكات دومين الدومين دومينات الدومينات
    الشهر شهر السنة سنة الاسبوع اسبوع الجاي الجاية اللي فات فاتت ده دي النهاردة النهارده دلوقتي بكرة يوم ايام خلال فاتورة فواتير الفواتير متأخر متأخرة المتأخرة اخر دفعة دفعات الدفعات سعر اقترح
    who what when where how much many is are was do does did has have had hasn haven didn t s the a an of on in for to from and with our we us me my i you divo show tell give all everything any about
    client clients customer company details account paid pay not yet still owe owes owed unpaid outstanding left balance money invoice invoices server servers hosting renew renews renewal renewals renewing subscription subscriptions domain domains
    this next last month week year today now days day due please price suggest`,
  ).split(" "),
);

const MONTHS: RegExp[] = [
  /يناير|\bjan(uary)?\b/, /فبراير|\bfeb(ruary)?\b/, /مارس|\bmarch\b/, /ابريل|\bapr(il)?\b/, /مايو|\bmay\b/, /يونيو|يونيه|\bjune?\b/,
  /يوليو|يوليه|\bjuly?\b/, /اغسطس|\baug(ust)?\b/, /سبتمبر|\bsep(tember)?\b/, /اكتوبر|\boct(ober)?\b/, /نوفمبر|\bnov(ember)?\b/, /ديسمبر|\bdec(ember)?\b/,
];

const LAST = /(الشهر|السنه|العام) (اللي |الي )?(فات|فاتت|الماضي)|اللي فات|\b(last|previous) (month|year)\b/;
const NEXT = /(الشهر|السنه) (اللي )?(الجاي|الجايه|جاي|القادم)|\bnext (month|year)\b/;

const key = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return key(d.getUTCFullYear(), d.getUTCMonth() + 1);
};

type When = { month: string } | { year: number };

/** The month or year a question names. A month without a year is the latest one that has begun. */
function whenOf(q: string): When | null {
  const now = todayCairo().slice(0, 7);
  const thisYear = Number(now.slice(0, 4));
  const year = Number(/\b(20\d\d)\b/.exec(q)?.[1]) || null;
  const named = MONTHS.findIndex((r) => r.test(q)) + 1 || Number(/شهر (1[0-2]|[1-9])( |$)/.exec(q)?.[1]) || 0;
  if (named) return { month: key(year ?? (named > Number(now.slice(5)) ? thisYear - 1 : thisYear), named) };
  if (year) return { year };
  const wholeYear = /السنه|العام|\byear\b/.test(q);
  if (LAST.test(q)) return wholeYear ? { year: thisYear - 1 } : { month: shift(now, -1) };
  if (NEXT.test(q)) return wholeYear ? { year: thisYear + 1 } : { month: shift(now, 1) };
  if (wholeYear) return { year: thisYear };
  if (/الشهر|\bmonth\b/.test(q)) return { month: now };
  return null;
}

function typeOf(q: string): Type | null {
  const site = /موقع|ويب|\b(web ?site|site)\b/.test(q);
  const system = /سيستم|نظام|\bsystem\b/.test(q);
  if (site && system) return "both";
  if (site) return "website";
  if (system) return "system";
  return /دعو|\binvit/.test(q) ? "invitation" : null;
}
function sizeOf(q: string): Size | null {
  if (/صغير|\bsmall\b/.test(q)) return "small";
  if (/متوسط|وسط|\bmedium\b/.test(q)) return "medium";
  return /كبير|\b(large|big)\b/.test(q) ? "large" : null;
}

const intentOf = (q: string) => INTENTS.find(([, r]) => r.test(q))?.[0] ?? null;
const nameWords = (q: string) => q.split(" ").filter((w) => w.length > 1 && !ASKING.has(w));

const SHOWN = 8;
/** ج.م. already ends with a dot, so a sentence that ends with it needs no other. */
const DOUBLE_DOT = /(ج\.م\.[\u200f\u2069]*)\.(?=\s|$)/g;
type Money = { amount: number; currency: string };

/** Names and amounts keep their own direction, or "InstaPay: 500" comes out shuffled inside Arabic. */
const iso = (v: string) => `\u2068${v}\u2069`;
const fill = (template: string, vars: Record<string, string | number>) =>
  fmt(template, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === "string" ? iso(v) : v])));

/** The words that carry a question's meaning, for comparing it with one he was taught. */
const wordsOf = (q: string) => new Set(q.split(" ").filter(Boolean).map((w) => (/^(ال|وال|بال)/.test(w) && w.length > 4 ? w.replace(/^(وال|بال|ال)/, "") : w)));

/**
 * What partners taught him. The same words always mean what they said; close wording counts only
 * when nothing else explains the question. The newest correction wins.
 */
async function learned(q: string) {
  const rows = await db.divoQuestion.findMany({ where: { taughtAs: { not: null } }, select: { text: true, taughtAs: true }, orderBy: { updatedAt: "desc" }, take: 500 });
  const words = wordsOf(q);
  let close: Teachable | null = null;
  let best = 0.6;
  for (const r of rows) {
    const topic = TEACHABLE.find((x) => x === r.taughtAs);
    const text = normalizeSearch(r.text);
    if (!topic || !text) continue;
    if (text === q) return { same: topic, close: topic };
    const theirs = wordsOf(text);
    const shared = [...theirs].filter((w) => words.has(w)).length;
    const score = shared / (theirs.size + words.size - shared);
    if (shared > 1 && (close ? score > best : score >= best)) [close, best] = [topic, score];
  }
  return { same: null, close };
}

export type LocalReply = DivoReply & { topic: string | null };

export async function localAnswer(turns: DivoTurn[], me: Me): Promise<LocalReply> {
  const asked = turns.filter((t) => t.role === "user").map((t) => t.text);
  const raw = asked.at(-1) ?? "";
  const lang: Lang = /[\u0600-\u06FF]/.test(raw) ? "ar" : "en";
  const t = lang === "ar" ? ar : en;
  const a = t.divo.answers;
  const q = normalizeSearch(raw);
  const before = normalizeSearch(asked.at(-2) ?? "");

  let topic: string | null = null;
  const say = (mood: Mood, ...lines: (string | null | false | undefined)[]): LocalReply => ({ ok: true, topic, mood, text: lines.filter(Boolean).join("\n").replace(DOUBLE_DOT, "$1") });
  const cash = (m: Money) => formatMoney(m.amount, m.currency, lang);
  const pounds = (n: number) => formatMoney(n, "EGP", lang);
  const both = (x: { EGP: number; USD: number }) => [x.EGP && pounds(x.EGP), x.USD && formatMoney(x.USD, "USD", lang)].filter(Boolean).join(" + ") || pounds(0);
  const on = (d: string | null) => (d ? formatDate(d, lang) : a.noDate);
  const every = (c: Cycle) => t.renewals.sub.every[c];
  const list = <T,>(items: T[], line: (x: T) => string) => [...items.slice(0, SHOWN).map((x) => `• ${line(x)}`), items.length > SHOWN && fill(a.more, { n: items.length - SHOWN })];

  // "And last month?", "a big one?": a detail alone continues the question before it.
  const taught = await learned(q);
  let intent = taught.same ?? intentOf(q);
  let context = "";
  if (!intent) {
    const prior = intentOf(before);
    if ((prior === "month" || prior === "renewals") && whenOf(q)) intent = prior;
    if (prior === "price" && (typeOf(q) || sizeOf(q))) [intent, context] = [prior, before];
  }
  // A question may open with a greeting; what he was taught says more than that.
  if (!intent || intent === "hello" || intent === "thanks") intent = taught.close ?? intent;
  topic = intent;

  /** A client named in the question. Each word must start a word of their name, so ordinary words don't match by accident. */
  async function client(): Promise<LocalReply | null> {
    const words = nameWords(q);
    // "لأحمد", "وأحمد", "بأحمد": try the word as typed, then without the letter joined to it.
    for (const tokens of [words, words.map((w) => (/^[لوب]/.test(w) && w.length > 3 ? w.slice(1) : w))]) {
      if (!tokens.length || tokens.length > 6) return null;
      const { matches, more_may_exist } = await divoData("find_client", { query: tokens.join(" ") }, me);
      const found = matches.filter((c) => {
        const own = normalizeSearch(`${c.name} ${c.company ?? ""}`).split(" ");
        return tokens.every((w) => own.some((o) => o.startsWith(w) || o.startsWith(`ال${w}`)) || (/^\d{4,}$/.test(w) && c.phone?.includes(w)));
      });
      if (!found.length) continue;
      topic = "client";
      const exact = found.filter((c) => normalizeSearch(c.name) === tokens.join(" "));
      if (found.length > 1 && exact.length !== 1) return say("thinking", a.which, ...found.map((c) => `• ${iso(c.name)}`), more_may_exist && a.whichMore);
      const c = exact[0] ?? found[0];
      const left = { EGP: 0, USD: 0 };
      for (const j of c.jobs) if (j.status !== "cancelled") left[j.left.currency as "EGP" | "USD"] += j.left.amount;
      const owes = left.EGP > 0 || left.USD > 0;
      return say(
        owes ? "explaining" : "happy",
        !c.jobs.length ? fill(a.clientNoJobs, { name: c.name }) : owes ? fill(a.clientOwes, { name: c.name, amount: both(left) }) : fill(a.clientClear, { name: c.name }),
        ...list(c.jobs, (j) =>
          j.status === "cancelled"
            ? `${iso(j.title)}: ${t.enums.engagementStatus.cancelled}`
            : fill(a.job, { title: j.title, price: cash(j.price), left: j.left.amount > 0 ? fill(a.jobLeft, { amount: cash(j.left) }) : a.jobPaid }),
        ),
        ...list(c.offers_not_agreed, (o) => fill(a.offer, { title: o.title, step: t.enums.engagementStatus[o.step] })),
        ...list(c.renewals, (r) => fill(a.renewal, { name: r.name, price: r.renewed_by === "client" ? t.renewals.clientRenews : `${cash(r.client_price)} ${every(r.every)}`, date: on(r.next_due) })),
        c.last_payment && fill(a.lastPayment, { amount: cash(c.last_payment), date: on(c.last_payment.on) }),
      );
    }
    return null;
  }

  // A named client wins over the general question: "أحمد عليه كام" is about أحمد.
  if (!taught.same && (intent === null || intent === "owes" || intent === "renewals" || (intent === "price" && !typeOf(`${q} ${context}`)))) {
    const found = await client();
    if (found) return found;
  }
  if ((intent === null || intent === "owes" || intent === "mine") && (await namesOtherPartner(q, me))) {
    topic = "private";
    return say("confident", a.private);
  }

  switch (intent) {
    case "who":
      return say("greeting", a.who, a.canDo);
    case "hello":
      return say("greeting", a.hello);
    case "thanks":
      return say("wink", a.welcome);
    case "write":
      return say("explaining", a.readOnly);

    case "count": {
      const n = await divoData("counts", {}, me);
      return say("confident", fill(a.counts, { clients: n.clients }), fill(a.countJobs, { open: n.jobs_in_progress, done: n.jobs_delivered, offers: n.offers_open }));
    }

    case "cash": {
      const c = await divoData("cash_position", {}, me);
      return say(
        c.free.amount < 0 ? "sad" : "confident",
        fill(a.cash, { total: cash(c.total_egp), free: cash(c.free) }),
        fill(a.cashParts, { treasury: cash(c.treasury), partners: cash(c.owed_to_partners) }),
        ...list(c.wallets.filter((w) => w.amount !== 0), (w) => `${iso(w.name)}: ${cash(w)}`),
        c.usd_not_priced && a.usdNotPriced,
      );
    }

    case "mine": {
      const { your_own_account: mine } = await divoData("cash_position", {}, me);
      if (!mine) return say("unsure", a.noAccount);
      return say(
        "confident",
        mine.owed_to_you.amount < 0 ? fill(a.mineOver, { amount: pounds(-mine.owed_to_you.amount) }) : fill(a.mine, { amount: cash(mine.owed_to_you) }),
        mine.you_owe_treasury.amount > 0 ? fill(a.mineOwe, { amount: cash(mine.you_owe_treasury) }) : a.mineOweNothing,
      );
    }

    case "month": {
      const when = whenOf(q) ?? { month: todayCairo().slice(0, 7) };
      const now = todayCairo().slice(0, 7);
      if ("month" in when ? when.month > now : when.year > Number(now.slice(0, 4))) return say("unsure", a.future);
      const months = "month" in when ? [when.month] : Array.from({ length: 12 }, (_, i) => key(when.year, i + 1)).filter((m) => m <= now);
      const sum = { revenue: 0, expenses: 0, net: 0, treasury: 0 };
      let best: { month: string; revenue: number } | null = null;
      let closed = false;
      for (const m of months) {
        const f = await divoData("month_summary", { month: m }, me);
        if ("error" in f) return { ok: false, topic, reason: "failed", mood: "error" };
        // Whole piasters: pounds with decimals must not be added as they are.
        sum.revenue += Math.round(f.revenue.amount * 100);
        sum.expenses += Math.round(f.expenses.amount * 100);
        sum.net += Math.round(f.net.amount * 100);
        sum.treasury += Math.round(f.treasury_purchases.amount * 100);
        if (f.revenue.amount > (best?.revenue ?? 0)) best = { month: m, revenue: f.revenue.amount };
        closed = f.closed;
      }
      return say(
        sum.net < 0 ? "sad" : sum.revenue > 0 ? "confident" : "explaining",
        /مصار|مصروف|صرفنا|دفعنا|\b(expens|spen)/.test(q) && fill(a.monthSpent, { amount: pounds(sum.expenses / 100) }),
        fill(a.month, { when: "month" in when ? formatMonth(when.month, lang) : String(when.year), revenue: pounds(sum.revenue / 100) }),
        fill(a.monthNet, { expenses: pounds(sum.expenses / 100), net: pounds(sum.net / 100) }),
        sum.treasury > 0 && fill(a.monthTreasury, { amount: pounds(sum.treasury / 100) }),
        "month" in when ? (closed ? a.monthClosed : a.monthOpen) : best && fill(a.bestMonth, { when: formatMonth(best.month, lang), amount: pounds(best.revenue) }),
      );
    }

    case "owes": {
      const o = await divoData("who_owes", {}, me);
      if (!o.clients_with_balance.length && !o.unpaid_invoices.length) return say("celebrating", a.nobodyOwes);
      const late = o.unpaid_invoices.filter((i) => i.overdue);
      return say(
        late.length ? "sad" : "explaining",
        fill(a.owes, { amount: both(o.totals) }),
        ...list(o.clients_with_balance, (c) => `${iso(c.client)}: ${both(c)}`),
        ...(o.unpaid_invoices.length ? [a.invoices, ...list(o.unpaid_invoices, (i) => fill(i.overdue ? a.invoiceLate : a.invoice, { number: i.number, client: i.client, amount: cash(i.left), date: on(i.due) }))] : []),
      );
    }

    case "renewals": {
      const today = todayCairo();
      const when = whenOf(q);
      const days = Number(/(\d{1,3}) (يوم|ايام|days?)/.exec(q)?.[1]) || (/اسبوع|\bweek\b/.test(q) ? 7 : 0);
      let from = "0000";
      let to: string | null = null;
      if (days) to = null;
      else if (when && "month" in when) [from, to] = [`${when.month}-01`, new Date(parseDay(`${shift(when.month, 1)}-01`).getTime() - 86_400_000).toISOString().slice(0, 10)];
      else if (when) [from, to] = [`${when.year}-01-01`, `${when.year}-12-31`];
      if (to && to < today) return say("unsure", a.renewalsPast);
      const ahead = to ? Math.round((parseDay(to).getTime() - parseDay(today).getTime()) / 86_400_000) : days;
      // Up to 400 days ahead is what the tool reads.
      const r = await divoData("renewals_due", ahead || to ? { days: Math.min(400, Math.max(1, ahead)) } : {}, me);
      const late = r.renewals.filter((x) => x.days_left < 0);
      const inside = r.renewals.filter((x) => x.days_left >= 0 && x.due! >= from && (!to || x.due! <= to));
      const span = when && !days ? ("month" in when ? formatMonth(when.month, lang) : String(when.year)) : fill(a.nextDays, { n: r.looking_ahead_days });
      const line = (x: (typeof inside)[number]) =>
        fill(a.renewal, { name: x.client ? `${iso(x.name)} (${iso(x.client)})` : x.name, price: x.renewed_by === "client" ? t.renewals.clientRenews : cash(x.client_price), date: on(x.due) });
      return say(
        late.length ? "surprised" : inside.length ? "explaining" : "happy",
        inside.length ? fill(a.renewals, { when: span, n: inside.length }) : fill(a.noRenewals, { when: span }),
        ...list(inside, line),
        ...(late.length ? [fill(a.renewalsLate, { n: late.length }), ...list(late, line)] : []),
      );
    }

    case "servers": {
      const words = nameWords(q);
      let { servers } = await divoData("servers", words.length ? { name: words.join(" ") } : {}, me);
      const unknown = words.length > 0 && !servers.length;
      if (unknown) ({ servers } = await divoData("servers", {}, me));
      if (!servers.length) return say("unsure", a.noServers);
      return say(
        "explaining",
        unknown && a.serverNotFound,
        ...servers.slice(0, SHOWN).flatMap((s) => [
          fill(a.server, { name: s.name, cost: cash(s.monthly_cost), charged: s.monthly_charged_egp === null ? a.unknown : pounds(s.monthly_charged_egp) }),
          ...(servers.length === 1 ? [[s.provider, s.ip, s.region].filter(Boolean).join(" · ")] : []),
          ...list(s.hosted, (h) => `${iso(h.name)} (${iso(h.client)})`),
        ]),
        servers.length > SHOWN && fill(a.more, { n: servers.length - SHOWN }),
      );
    }

    case "price": {
      const type = typeOf(q) ?? typeOf(context);
      if (!type) return say("thinking", a.priceWhich);
      const size = sizeOf(q) ?? sizeOf(context);
      const currency = /دولار|\b(usd|dollars?)\b/.test(`${q} ${context}`) ? "USD" : "EGP";
      const p = await divoData("price_suggestion", { type, size, currency }, me);
      const kind = [t.enums.engagementType[type], size ? t.enums.engagementSize[size] : t.engagements.prices.noSize].join(lang === "ar" ? "، " : ", ");
      if (!p.enough_data) return say("unsure", fill(a.priceFew, { kind, n: p.comparables, min: p.needed }), !size && a.priceSize);
      return say(
        "confident",
        fill(a.price, { kind, amount: cash(p.median), n: p.comparables }),
        fill(a.priceRange, { min: formatMoney(p.range.min, currency, lang), max: formatMoney(p.range.max, currency, lang) }),
        fill(a.priceLatest, { title: p.most_recent.title, amount: cash(p.most_recent), date: on(p.most_recent.on) }),
        p.usual_renewal && fill(a.priceRenewal, { amount: `${cash(p.usual_renewal)} ${every(p.usual_renewal.every)}` }),
        !size && a.priceSize,
      );
    }
  }
  return say("unsure", a.lost, a.canDo);
}

/** Partners' accounts are private, so a question about another partner gets that answer, not a shrug. */
async function namesOtherPartner(q: string, me: Me) {
  const spelled: Record<string, string> = { zeyad: "زياد", rawan: "روان", hana: "هنا" };
  const others = await db.partner.findMany({ where: { id: { not: me.id } }, select: { name: true } });
  const words = q.split(" ");
  return others.some(({ name }) => {
    const first = normalizeSearch(name).split(" ")[0];
    return words.some((w) => w === first || w === spelled[first] || w === `ل${spelled[first]}`);
  });
}
