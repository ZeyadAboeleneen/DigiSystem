# Digitiva OS — Complete Build Brief

> **How to use this document.** This is the full specification for an internal operations app for Digitiva. Build it from scratch, phase by phase, in the order given in section 12. Do not add features outside this document without asking. Where this document says "configurable", store the value in the database, never hard-code it. Where it says "never invent", the system must show an empty or "not enough data" state instead of a guess.

---

## 1. Product

**Name:** Digitiva OS (working title).

**What it is.** One internal web app that runs Digitiva's day-to-day: who the clients are, what work was delivered to them, every asset the company runs (websites, systems, digital invitations, domains, subscriptions) and which server each one sits on, every renewal with what it costs and what the client is charged for it, and how the month's money is split between the three partners.

**Who uses it.** Three partners — Zeyad, Rawan, Hana. All three have the same role and the same permissions. No admin hierarchy. No client logins in v1.

**Platform.** A responsive web app, installable on iPhone from Safari as a PWA (no App Store, no native build). Must feel like a normal mobile app once installed: full screen, own icon, no browser chrome.

**Language and design.** Interface in Egyptian Arabic with English technical terms mixed in naturally (e.g. "Dashboard", "Renewal", "Invoice" can stay English where that is how the team says it). RTL throughout. Simple, obvious, and visually sharp — a small number of clear screens, not a dense admin panel.

**The first question the app must answer:** "معانا كام دلوقتي" — how much cash do we have right now. That is the home screen.

---

## 2. Principles (non-negotiable)

1. **Cash basis.** Money counts when it is actually received or paid. An issued invoice that has not been paid is not revenue.
2. **Native currency.** Anything priced in USD is stored in USD and stays in USD. Conversion to EGP happens only for reporting, at the rate recorded on that transaction's date. Never re-convert history at today's rate.
3. **History is immutable.** Partner percentages, treasury percentage and FX rates are effective-dated. Changing a value today closes the old record and opens a new one. No historical figure is ever rewritten.
4. **No invented numbers.** Any suggestion based on history requires a minimum amount of real data. Below that threshold the system says there is not enough data.
5. **Two dates on every record.** `occurred_on` is the real-world date, set by the user, and may be in the past. `created_at` is automatic. Every report, total and split uses `occurred_on`.
6. **One database.** Everything — clients, assets, money, and later DIVO — reads and writes the same Postgres database. No second source of truth.

---

## 3. Glossary

- **Engagement** — one piece of work sold to a client: a website, a system, both, a digital invitation, or other.
- **Asset** — a thing the company runs or owns on a client's behalf: website, system, domain, subscription. Has a server and an expiry.
- **Server** — a hosting machine, with a provider, IP and monthly cost.
- **Renewal** — a recurring cost and/or charge with a due date: a domain, a hosting plan, a SaaS subscription, a maintenance agreement.
- **Treasury** — a company cash reserve held back before profit is split. Used to pay for company purchases, and can be lent from and repaid.
- **Distributable** — what is left for the partners after expenses and the treasury cut.

---

## 4. Functional requirements

### 4.1 Clients
- Create, edit, archive a client. Fields: name, company, phone, email, first work date, status, notes.
- A client page shows everything tied to them: engagements, assets, servers used, payments, renewals, contracts.
- A client may own their own domain or hosting and renew it themselves. That must still be recorded (see 4.5).

### 4.2 Engagements (the work)
- Every piece of work is recorded against a client with: type (website | system | both | invitation | other), title, scope notes, price, currency, billing cycle (one-off | monthly | yearly), delivery date, status.
- Scope notes capture what actually went into it — pages, features, integrations, anything extra that was done beyond the original deal.
- One client can have many engagements over time; the history is the point.

### 4.3 Servers
- Record each server: name, provider, IP, region, monthly cost and its currency, notes.
- A server page lists everything hosted on it.

### 4.4 Assets
- Each asset records: client, the engagement it came from, kind (website | system | domain | subscription | other), name, URL, server, provider, status, notes.
- This is the row that answers "what is this and where does it live". Filtering assets by server gives the full inventory of that server.
- An asset may have a renewal attached (its expiry).

### 4.5 Renewals
This is the most important module after the money rules. A renewal has two independent sides:

- **Cost side** — what Digitiva pays. `cost_amount` + `cost_currency`.
- **Price side** — what the client is charged. `client_price` + `client_currency`.

And one ownership flag:

- **renewed_by = digitiva** — we pay the cost and charge the client. Margin = client_price − cost, computed in the same currency and shown in EGP at the renewal date.
- **renewed_by = client** — the client owns and renews it themselves. No cost, no charge, no margin. Recorded only so the asset and its expiry are known.

Example: a site sold for 10,000 EGP. The domain costs $20/year and the client is charged $50/year. Cost = 20 USD, price = 50 USD, renewed_by = digitiva. Margin is $30/year and stays $30 whatever the dollar does.

Renewal fields: name, vendor, client (nullable), asset (nullable), renewed_by, cost_amount, cost_currency, client_price, client_currency, cycle (monthly | yearly), next_due_at, notes.

**Alert rule:** 30 days before `next_due_at`, create a notification and show the item in the "Due soon" list, on both sides — "renew this" for the cost and "collect this" for the charge. The 30-day window is configurable.

### 4.6 Payments
- A payment records: client, engagement and/or renewal, amount, currency, FX rate to EGP at that date, computed amount_egp, received date, method, note.
- A payment against a renewal is what realises that renewal's margin.

### 4.7 Expenses
- Category, vendor, amount, currency, FX rate, amount_egp, paid date, note.
- Company expenses (servers, tools, subscriptions) live here; client-specific pass-through costs are recorded as renewal cost where they belong to a renewal.

### 4.8 Treasury
- A percentage of monthly revenue is held back into the treasury before profit is split. Starts at 10% and is changeable per month; stored effective-dated.
- Treasury is a real balance, not a report line: it can be spent on a company purchase, lent out, and repaid. Movements are recorded as `treasury_moves`: deposit | withdrawal | loan_out | loan_in, with amount, currency, date, note.
- The treasury balance is shown alongside cash on hand.

### 4.9 Partners and shares
- Partners: name, phone, email, active_from, active_to.
- Shares are effective-dated (`partner_shares`): percentage, effective_from, effective_to. The sum of active percentages must equal 100 and is validated on save.
- A partner who joins mid-month receives the full month's share.
- Changing a percentage closes the current row and opens a new one; nothing is edited in place.

### 4.10 Reports
One screen with a period picker: this month / this year / all time / custom range. For the chosen period it shows:

- Revenue (payments received)
- Renewal margin (price − cost on renewals settled in the period)
- Expenses
- Treasury cut
- Net profit (distributable)
- Per-partner share
- Per-client totals
- **USD exposure**: total USD the company is committed to pay over the next 12 months.

### 4.11 Price intelligence
When a new engagement is entered, the system compares it against history on type plus rough scope and, if there are **at least 3 comparable records**, shows: median price, range, the most recent comparable price, and the typical renewal for that type. Below 3 records it shows "not enough data" and suggests nothing. It never interpolates a number from thin data.

### 4.12 Contracts, invoices and receipts
- **Contracts** have their own section: a library of templates, the ability to generate a contract for a client from a template, store the generated PDF, and upload the signed copy. Status: draft | sent | signed.
- **Invoices and receipts** are generated per client and per engagement, as PDF, with the company details, client details, line items, currency and date.
- Nothing is sent automatically; the user downloads and sends it.

### 4.13 DIVO
- A dedicated full-screen page in the app: a chat with DIVO, reading the same database through a tool layer.
- v1 scope is question answering and a few safe actions: "how much do we have", "which renewals are due", "how much did we make this month", "who has not paid", "show me everything on server X", "suggest a price for a website like this one".
- DIVO must answer from the database, never from assumption. If it does not know, it says so.
- The character assets exist separately; v1 needs only the page and the tool layer, with DIVO's name and avatar in the header.

### 4.14 Notifications
- In-app notification list plus Web Push (requires the PWA to be installed; iOS 16.4+).
- Generated by: renewal due within 30 days, renewal overdue, payment overdue, and the daily morning check (see 8).

---

## 5. Data model (Postgres, via Prisma)

Every table has `id` (uuid), `created_at` (timestamptz, default now), `updated_at`. Every user-facing record also has `occurred_on` (date, user-set, defaults to today).

**partners** — name, phone, email, active_from (date), active_to (date, nullable)

**partner_shares** — partner_id → partners, pct (numeric 5,2), effective_from (date), effective_to (date, nullable). Constraint: no overlapping ranges per partner; app validates that active percentages sum to 100.

**clients** — name, company, phone, email, first_work_at (date), status (active | paused | archived), notes

**engagements** — client_id, type (website | system | both | invitation | other), title, scope_notes, price (numeric), currency (EGP | USD), billing_cycle (one_off | monthly | yearly), delivered_at (date), status (lead | in_progress | delivered | cancelled)

**servers** — name, provider, ip, region, monthly_cost (numeric), cost_currency, notes

**assets** — client_id, engagement_id (nullable), kind (website | system | domain | subscription | other), name, url, server_id (nullable), provider, status (active | suspended | expired), notes

**renewals** — name, vendor, client_id (nullable), asset_id (nullable), renewed_by (digitiva | client), cost_amount (numeric), cost_currency, client_price (numeric), client_currency, cycle (monthly | yearly), next_due_at (date), notes

**payments** — client_id, engagement_id (nullable), renewal_id (nullable), amount, currency, fx_rate (numeric), amount_egp (numeric), received_at (date), method, note

**expenses** — category, vendor, amount, currency, fx_rate, amount_egp, paid_at (date), note

**treasury_moves** — kind (deposit | withdrawal | loan_out | loan_in), amount, currency, date, note

**treasury_pct** — pct (numeric 5,2), effective_from (date)

**fx_rates** — date (unique), usd_egp (numeric)

**contracts** — client_id, engagement_id (nullable), template_id (nullable), status (draft | sent | signed), file_url, signed_at (date)

**contract_templates** — name, body (text)

**notifications** — kind, entity_type, entity_id, due_at, sent_at, read_at

**settings** — key (unique), value (jsonb). Keys include base_currency, business_name, renewal_alert_days, default_treasury_pct.

**Indexes:** payments(received_at), expenses(paid_at), renewals(next_due_at), assets(server_id), assets(client_id), partner_shares(effective_from).

---

## 6. Business rules (exact)

### 6.1 Currency
Every money row stores `amount`, `currency`, `fx_rate` (EGP per 1 USD at that date) and `amount_egp = amount × fx_rate` (or `amount` when currency is EGP). `amount_egp` is stored, not computed on read. Reports sum `amount_egp`.

### 6.2 Monthly calculation
For a month M:

1. revenue = Σ payments.amount_egp where received_at ∈ M
2. renewal_margin = Σ (client_price − cost) on renewals settled in M, converted at the renewal date's rate
3. expenses = Σ expenses.amount_egp where paid_at ∈ M
4. treasury_cut = revenue × treasury_pct(M)
5. distributable = revenue + renewal_margin − expenses − treasury_cut
6. partner_share_i = distributable × share_pct_i(M)

### 6.3 Cash on hand
cash_on_hand = Σ payments − Σ expenses − Σ treasury loan_out + Σ treasury loan_in, shown per currency and totalled in EGP at today's rate. Treasury balance is shown separately.

### 6.4 Effective dating
`treasury_pct` and `partner_shares` are resolved for a date by finding the row where `effective_from <= date` and (`effective_to` is null or `effective_to > date`). Changing a value: set `effective_to` on the current row to the day before the change, insert the new row with `effective_from` = the change date.

### 6.5 Validation
- Active partner percentages must total exactly 100.
- A payment in USD must have an fx_rate; the app pre-fills today's rate and lets the user override it.
- A renewal with renewed_by = client must have zero cost and zero client_price.
- `occurred_on` may not be in the future for payments and expenses.

---

## 7. Screens

**Navigation:** four bottom tabs — الرئيسية (Home), العملاء (Clients), الفلوس (Money), ديڤو (DIVO).

**Home**
- Cash on hand: EGP and USD balances, with the total in EGP at today's rate.
- Treasury balance.
- Due soon: renewals within 30 days, with cost and charge side by side.
- This month at a glance: revenue, expenses, net profit.
- Quick actions: add client, add payment, add renewal.

**Clients**
- Searchable list: name, company, status, total billed.
- Client detail: header (contact, since date), then tabs for engagements, assets, servers, payments, renewals, contracts.

**Money**
- Period picker at the top.
- Summary cards, then: payments list, expenses list, treasury movements, partner shares.
- "Add payment" and "Add expense" always one tap away.

**DIVO**
- Full-screen chat. Suggested questions as chips on first open.

**Settings** (inside Home, not a fifth tab): partners and shares, treasury percentage, currencies and FX, servers, contract templates, business details.

**Every create/edit form** includes an "occurred on" date field, defaulting to today, editable to any past date.

---

## 8. Background jobs

A daily job at 09:00 Africa/Cairo:

1. Renewals due within 30 days → notification, both cost and charge sides.
2. Renewals overdue → notification.
3. Clients with a payment overdue by more than 14 days → notification.
4. Servers whose monthly cost exceeds the total monthly charge of the clients hosted on them → notification.
5. Clients with no engagement or payment in 90 days → notification.

Each notification is created once per item per cycle; no duplicates.

---

## 9. Auth and security

- Magic link by email as the base login. Three permitted emails, seeded.
- Passkey (WebAuthn) offered after the first successful login, per device, enabling Face ID on iOS. Requires the PWA to be installed and iOS 16+.
- All routes behind auth. No public pages.
- Nightly `pg_dump` to object storage, 30-day retention.

---

## 10. Tech stack

- Next.js (App Router) + TypeScript
- Prisma ORM + Postgres 16
- Tailwind CSS + shadcn/ui, RTL configured
- Arabic font: IBM Plex Sans Arabic or Cairo
- Auth: magic link (e.g. Auth.js email provider) + WebAuthn
- PWA: `manifest.json` with `display: standalone`, icons, service worker, offline shell
- Hosting: existing VPS, Docker Compose (app, postgres, caddy for TLS), nightly backup cron
- No external AI dependency in v1 beyond the DIVO page's model calls

---

## 11. Project structure (suggested)

```
/app
  /(auth)/login
  /(app)/page.tsx            → Home
  /(app)/clients
  /(app)/clients/[id]
  /(app)/money
  /(app)/divo
  /(app)/settings
  /api/...
/prisma/schema.prisma
/lib/money.ts               → currency, fx, monthly calc
/lib/effective.ts           → effective-dated lookups
/components
/public/manifest.json
```

---

## 12. Build phases and acceptance criteria

**Phase 0 — skeleton (1 day)**
- Repo, Prisma schema, migrations, auth, PWA manifest and icons.
- Empty Home screen with the four tabs.
- **Done when:** the app is installed on the iPhone from Safari, opens full screen, and login works by magic link.

**Phase 1 — the core (week 1)**
- Clients, engagements, servers, assets, renewals with cost/price/ownership, due soon, backdating on every form.
- **Done when:** every real client and every asset Digitiva runs can be entered, and each renewal shows its next due date and what it costs and charges.

**Phase 2 — money**
- Payments, expenses, treasury moves, partner shares, monthly calculation, reports with period picker, FX.
- **Done when:** a full past month can be entered with real numbers and the split matches a manual calculation to the pound.

**Phase 3 — intelligence**
- DIVO page with the tool layer, price suggestions from history.
- **Done when:** "معانا كام" and "إيه اللي بيتجدد الشهر الجاي" are answered correctly from live data, and a new engagement shows a price range only when 3 comparables exist.

**Phase 4 — documents and alerts**
- Contracts with templates and PDF, invoices and receipts as PDF, Web Push notifications.
- **Done when:** a contract can be generated, signed and stored against a client, and a renewal notification arrives on the phone 30 days out.

---

## 13. Out of scope for v1

Client portal and client logins · online payments · native apps · inventory · multi-branch · payroll · accounting-system integration · automatic bank import.

---

## 14. Seed data required

- Three partners with an initial 30/30/30 split and treasury at 10%.
- Business details from the brand guidelines.
- Nothing else. Real clients, assets and money are entered by the user from phase 1 onward.

---

## 15. Open questions (answer before phase 2)

1. USD rate: entered manually by the user, or fetched daily from an API?
2. Is there an existing contract the first template should be built from?
3. Which invoice numbering format should be used?
