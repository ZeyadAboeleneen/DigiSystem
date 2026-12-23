# Digitiva OS — Complete Build Brief (v1.5)

> **How to use this document.** This is the full specification for an internal operations app for Digitiva. Build it phase by phase, in the order given in section 12. Do not add features outside this document without asking. Where this document says "configurable", store the value in the database, never hard-code it. Where it says "never invent", the system must show an empty or "not enough data" state instead of a guess.

### Changes in v1.1 (decided 2026-12-21)

- **Split model fixed.** Costs come out first, then the treasury cut, then the partners. The renewal margin is display-only and is no longer added to profit, because the old formula counted it twice (§6.2).
- **Treasury % is per month and can be 0.** When it is lowered, the difference goes to the partners (§4.9).
- **Partner balance** is a new running account per partner. It records shares not yet withdrawn, money a partner paid out of pocket, loans in both directions, and payouts (§4.10).
- **Deficits.** A month that loses money is covered by the treasury. If the treasury cannot cover it, the system asks for a loan from a partner (§6.3).
- **Treasury loans to a partner** are deducted automatically from that partner's next share (§6.3).
- **Wallets** are new. Every pound sits somewhere: Zeyad's InstaPay, Rawan's InstaPay, the company Vodafone Cash, cash in hand (§4.6).
- **Renewal cycles** are new, so renewal history is never overwritten (§4.5).
- **Invoices** are now a table, numbered `DGV-YYYY-NNNN`. They carry due dates, which is how "who has not paid" works (§4.12).
- **Engagements are one-off.** Anything recurring is a renewal.
- **Quick sale** is a single form for the common case: a digital invitation, paid on the spot (§4.2).
- **Login** is a 6-digit email code instead of a magic link, because iOS PWAs do not share sessions with Safari. A passkey comes after (§9).
- **USD rate** is entered manually and pre-filled with the last recorded rate.
- **Design.** Dark navy is the main surface. White is used sparingly. Red and amber are allowed for status only (§7.1).
- **Hosting.** Docker Compose behind the server's existing nginx. No Caddy, and no integration with the removed Digitiva Panel (§10).
- **Dropped from the website checklist:** cookie banner, legal pages, SEO/OG, sitemap, GA4 (§16).
- **Language (decided 2026-12-21, after v1.1).** English is the main language and Arabic the second; each partner switches in Settings. Quick sale moves to Phase 2, because it records a payment into a wallet (§1, §12).

### Changes in v1.6 (2026-12-23)

- **Subscriptions are part of the sale.** Quick sale, a new job and an offer ask "Is there a subscription?" and create the renewal themselves, linked to the job (§4.2, §4.5).
- **More periods:** a renewal comes due every 1, 2, 3, 6 or 12 months. Short periods are alerted later, not 30 days ahead (§4.5).

### Changes in v1.5 (2026-12-22)

- **Phases 5 to 9** are written down for after v1 (§12). None has started, and none is needed to finish v1.
- **Sign-in email.** Each partner can change their own in Settings, confirmed by a code sent to the new address (§9).

### Changes in v1.4 (decided 2026-12-22)

- **Partner accounts are private.** Each partner sees and changes only their own balance, history, payouts, deposits, corrections and treasury loans (§1, §4.10). Company money (wallets, treasury, revenue, expenses, month close) stays shared.
- **Business details** are edited in Settings, with room for extra lines such as a tax number. They are printed on invoices, receipts and contracts (§7).

### Changes in v1.3 (decided 2026-12-22)

- **Expenses before or after the split.** Each close asks whether the month's expenses come off the revenue before the split, or out of the company's share after it (§6.2). The choice starts from the last closed month's.

### Changes in v1.2 (decided while building Phase 2, 2026-12-21)

- **Ledger signs corrected.** A partner's balance is what the company owes them. `loan_to_company` is now − and its repayment +, and the separate `treasury_loan` ledger row is gone (§4.10, §6.3).
- **One identity holds at all times:** cash in wallets = treasury + what is owed to partners + free (§6.4).
- **Transfer fees** count as expenses of the month they were paid in (§6.2).
- **Close order.** A month can only be closed after it ends and after every earlier month with money in it is closed. Only the latest closed month can be reopened (§6.2).
- **A closed month shows what its close wrote,** not a fresh calculation from today's balances (§6.2).
- **A treasury loan** may not be larger than the treasury balance (§6.6).
- **Wallets** have an opening balance and date. Rows dated before that date do not count (§6.4).

---

## 1. Product

**Name:** Digitiva OS (working title).

**What it is.** One internal web app that runs Digitiva's day-to-day:
- who the clients are, and what work was delivered to them
- every asset the company runs (websites, systems, digital invitations, domains, subscriptions) and which server each one sits on
- every renewal, with what it costs and what the client is charged
- where the money physically is
- how each month's money is split between the company and the three partners

**Who uses it.** Three partners — Zeyad, Rawan, Hana. All three have the same role and the same permissions, except that each partner account is private to its owner (§4.10). No admin hierarchy. No client logins in v1.

**Platform.** A responsive web app, installable on iPhone from Safari as a PWA (no App Store, no native build). Once installed it must feel like a normal mobile app: full screen, its own icon, no browser chrome.

**Language and design.** English is the main language (LTR) and Egyptian Arabic the second (RTL). Each partner picks a language in Settings, and the choice is kept on that device. Every screen, message and error exists in both. Data stays as typed: an Arabic client name is shown as-is in the English interface. Simple, obvious, and visually sharp — a small number of clear screens, not a dense admin panel.

**The first question the app must answer:** "معانا كام دلوقتي" — how much money we have right now, where it is, and how much of it is really free. That is the home screen.

---

## 2. Principles (non-negotiable)

1. **Cash basis.** Money counts when it is actually received or paid. An issued invoice that has not been paid is not revenue.
2. **Native currency.** Anything priced in USD is stored in USD and stays in USD. Conversion to EGP happens only for reporting, at the rate recorded on that transaction's date. Never re-convert history at today's rate.
3. **History is immutable.** Partner weights, treasury percentage and FX rates are effective-dated. A closed month is locked. No historical figure is ever rewritten. Corrections are new rows.
4. **No invented numbers.** Any suggestion based on history needs a minimum amount of real data. Below that threshold the system says there is not enough data.
5. **One business date per record.** Every money row has one real-world date, set by the user, which may be in the past: `received_at` for payments, `paid_at` for expenses, `occurred_on` for everything else. `created_at` is automatic. Every report, total and split uses the business date.
6. **One database.** Everything — clients, assets, money, and later DIVO — reads and writes the same Postgres database. No second source of truth.
7. **Every pound has a location.** Every incoming or outgoing amount names the wallet it went into or came out of, or names the partner who paid it personally.
8. **A partner's money is never lost.** Anything a partner is owed, or owes, lives in their partner balance until it is settled.
9. **Who did it.** Every money row records `created_by` (the logged-in partner).

---

## 3. Glossary

- **Engagement** — one piece of work sold to a client: a website, a system, both, a digital invitation, or other. Always one-off.
- **Asset** — something the company runs or owns on a client's behalf: website, system, domain, subscription. Has a server and an expiry.
- **Server** — a hosting machine, with a provider, IP and monthly cost.
- **Renewal** — a recurring cost and/or charge: a domain, a hosting plan, a SaaS subscription, a maintenance or license agreement.
- **Renewal cycle** — one period of a renewal (e.g. "domain X, 2027"), with its due date, the cost paid, and the charge collected.
- **Wallet** — a place money physically sits: an InstaPay account, a Vodafone Cash line, cash in hand, a USD card.
- **Treasury** — the company reserve. It is an earmarked part of the money in the wallets, not a separate location. It is filled by the monthly cut, covers deficits and company purchases, and can lend to a partner.
- **Partner balance** — a running account per partner. Positive means the company owes the partner; negative means the partner owes the company.
- **Month close** — the end-of-month action that computes and locks the split.
- **Net** — what the month earned after its costs.
- **Distributable** — net after the treasury cut. Split between the partners.

---

## 4. Functional requirements

### 4.1 Clients
- Create, edit and archive a client. Fields: name, company, phone, email, first work date, status, notes.
- A client page shows everything tied to them: engagements, assets, servers used, payments, renewals, invoices, contracts, and the outstanding balance.
- A client may own their own domain or hosting and renew it themselves. That must still be recorded (see 4.5).
- Search tolerates Arabic spelling variants (ا/أ/إ/آ, ة/ه, ى/ي, tashkeel removed) and mixed Arabic/English.

### 4.2 Engagements (the work)
- Every piece of work is recorded against a client with: type (website | system | both | invitation | other), title, scope notes, size (small | medium | large), price, currency, delivery date, status.
- Engagements are **one-off**. Any recurring charge (maintenance, license subscription, hosting) is a renewal linked to the engagement.
- Scope notes capture what actually went into it — pages, features, integrations, and anything extra beyond the original deal.
- One client can have many engagements over time; the history is the point.
- **Balance** = price − Σ payments on the engagement. A deposit followed by "the rest" is simply two payments.
- **Quick sale** is one short form for the most common case: a digital invitation paid now. It takes the client's name (existing or new), the title, the amount, the wallet and the date, and it creates the client (if new), the engagement and the payment in one step.
- **"Is there a subscription?"** is an optional question on quick sale, a new job and an offer: its period, its price (in the sale's currency) and its first due date (left empty: one period after the sale). Saving the sale, or agreeing the offer, creates the renewal in the same step, linked to the engagement, with a cost of 0 until someone adds one. It is never revenue until a payment is recorded. An offer may be a subscription alone, with no one-time price. Cancelling a job does not stop its subscription; that is done on the renewal.

### 4.3 Servers
- Record each server: name, provider, IP, region, monthly cost and its currency, notes.
- A server page lists everything hosted on it, and compares the server's monthly cost with what its clients are charged for hosting.

### 4.4 Assets
- Each asset records: client, the engagement it came from, kind (website | system | domain | subscription | other), name, URL, server, provider, status, notes.
- This is the row that answers "what is this and where does it live". Filtering assets by server gives the full inventory of that server.
- An asset may have a renewal attached (its expiry).

### 4.5 Renewals
This is the most important module after the money rules. A renewal has two independent sides:

- **Cost side** — what Digitiva pays: `cost_amount` + `cost_currency`. It may be 0, e.g. the yearly license of Digitiva's own product, DigiSpace.
- **Price side** — what the client is charged: `client_price` + `client_currency`.

And one ownership flag:

- **renewed_by = digitiva** — we pay the cost and charge the client.
- **renewed_by = client** — the client owns it and renews it themselves. No cost, no charge. It is recorded only so that the asset and its expiry are known.

**Renewal cycles.** Each period of a renewal is its own row, so history is never overwritten. A cycle has a due date, a status (upcoming | due | paid_cost | collected | settled | skipped), the expense that paid its cost (if any), and the payment that collected its charge (if any). When a cycle is settled, the next cycle is created with the next due date.

**Margin is display-only.** For a cycle, margin = collected EGP − cost EGP, each side at its own date's rate. It appears on the renewal and in reports, but it is **not** added into profit: the collection is already revenue and the cost is already an expense.

Example: a site sold for 10,000 EGP. The domain costs $20/year and the client is charged $50/year. The cycle's cost is a $20 expense and its collection is a $50 payment. The margin shown is $30.

Renewal fields: name, vendor, client (nullable), asset (nullable), engagement (nullable), server (nullable, for hosting), renewed_by, cost_amount, cost_currency, client_price, client_currency, cycle (monthly | two_months | quarterly | half_yearly | yearly), notes.

**Alert rule:** N days before a cycle's due date (default 30, configurable; for short periods never more than 7 days for monthly, 14 for every 2 or 3 months), the cycle appears in "Due soon" with two actions side by side — "renew this" for the cost and "collect this" for the charge — and a notification is created.

### 4.6 Wallets and money in
- **Wallets:** name, kind (instapay | vodafone_cash | bank | cash | card | other), currency, holder (a partner, or the company), active.
- Every wallet starts from an **opening balance** on a chosen date, so the app can start from today's reality without re-entering all history.
- **Payments:** client, engagement (nullable), renewal cycle (nullable), invoice (nullable), amount, currency, fx_rate, amount_egp, received_at, wallet, method note.
- **Transfers** move money between wallets (e.g. from Rawan's InstaPay to the company Vodafone), with an optional fee.

### 4.7 Expenses
- An expense records: category, payee/vendor, amount, currency, fx_rate, amount_egp, paid_at, note, and:
  - **paid_from**: a wallet, **or** a partner personally. A personal payment credits that partner's balance ("ليا").
  - **charged_to**: `month` (default) — an operating cost that reduces this month's net. Or `treasury` — a company purchase paid from the reserve, which reduces the treasury and does not touch the month's net.
  - optional link to a renewal cycle (its cost side) or a server.
- Categories (configurable): servers, domains, subscriptions/tools, ads & promotion, salaries & freelancers, printing, equipment, other.

### 4.8 Treasury
- The treasury percentage is set per month. The default is 10%, it is changeable, and it may be 0. It is stored effective-dated, and the close screen lets you override it for that month.
- The treasury balance is built from `treasury_moves`:
  - `cut` (+) — from the month close
  - `expenses` (−) — the month's expenses, when they are taken off after the split (§6.2)
  - `deficit_cover` (−)
  - `purchase` (−) — an expense charged to the treasury
  - `loan_out` (−) — to a partner
  - `loan_repaid` (+)
  - `adjustment` (±, needs a note)
  - `opening` (+)
- The treasury may go below zero only if a partner explicitly approves it at close. Otherwise the shortfall becomes a partner loan (§6.3).

### 4.9 Partners and weights
- Partners: name, phone, email, active_from, active_to.
- Each partner has a **weight** in the partners' pool (`partner_weights`: weight, effective_from, effective_to). The seed is 1 : 1 : 1. With treasury at 10%, each partner receives 30% of net. With treasury at 0%, each receives 33.33%.
- A partner who joins mid-month receives the full month's share. Weights for a month are resolved as of its last day.
- Changing a weight closes the current row and opens a new one; nothing is edited in place.

### 4.10 Partner balance
**Private to its owner.** A partner can open and change only their own account; the server refuses anything else, and DIVO only knows the account of the partner asking. On shared screens another partner's payout or loan shows its amount as "Another partner", without a name or note, so wallets and the treasury still add up. The close and the reports show only the reader's own share. An expense is a company record, so who paid it stays visible to all.

A ledger per partner (`partner_ledger`). Every entry carries a date, an amount in EGP, a kind and a note:

| kind | sign | when |
|---|---|---|
| `share` | + | the month close assigns the partner's share |
| `payout` | − | the partner actually takes money (from a wallet) |
| `deposit` | + | the partner puts their own money into a wallet |
| `paid_personally` | + | the partner paid a company expense from their own pocket |
| `loan_to_company` | − | the partner takes on the part of a deficit the treasury could not cover |
| `loan_to_company_repaid` | + | the company repays it (automatically at the next positive close, before the treasury cut) |
| `treasury_loan_deducted` | − | at close, part of the share goes back to the treasury to repay a treasury loan |
| `adjustment` | ± | needs a note |

A share that is not withdrawn simply stays as a positive balance. It is owed to the partner, and the company may still spend the cash — the home screen shows how much is owed.

`loan_to_company` is negative because the loss has already left the wallets. If it pulls the partner's balance below zero, the partner puts that money into a company wallet, recorded as a `deposit`. Either way it comes back as `loan_to_company_repaid` before the next split.

A treasury loan does not touch the partner ledger when it is given: it is a payout from a wallet plus a `loan_out` treasury move (§6.3).

### 4.11 Reports
One screen with a period picker: this month / this year / all time / custom range. For the chosen period it shows:

- Revenue (payments received)
- Expenses (charged to the month) and treasury purchases, separately
- Net
- Treasury cut
- Distributable and per-partner share
- Renewal margin (informational)
- Per-client totals and outstanding balances
- **USD exposure:** the total USD the company is committed to pay over the next 12 months (renewal cycle costs and USD server costs).

### 4.12 Invoices, receipts and contracts
- **Invoices:** number (`DGV-YYYY-NNNN`, the counter restarts each year and is never reused), client, engagement and/or renewal cycle, lines, currency, issued_at, due_at, status (draft | issued | paid | void). "Paid" means the payments linked to the invoice cover its total.
- **Receipts** are generated per payment.
- **Contracts** have their own section: a library of templates, the ability to generate a contract for a client from a template, store the generated PDF, and upload the signed copy. Status: draft | sent | signed. The first template is the existing DigiSpace license contract, with its blanks turned into fields. Price, amount paid, payment terms and subscription period vary per client; what is left and the amounts in words are worked out from them, and the lines about a remainder appear only when there is one.
- PDFs are rendered from HTML by headless Chromium, using the Cairo and Poppins fonts. This is needed for correct Arabic shaping.
- Nothing is sent automatically; the user downloads and sends it.

### 4.13 Price intelligence
When a new engagement is entered, the system compares it with past engagements of the same type and size. If there are **at least 3 comparable records**, it shows the median price, the range, the most recent comparable price, and the typical renewal for that type. Below 3 records it shows "not enough data" and suggests nothing. It never interpolates a number from thin data.

### 4.14 DIVO
- A dedicated full-screen page in the app: a chat with DIVO, which reads the same database through a tool layer.
- v1 is **read-only**: question answering only. Example questions: "how much do we have", "which renewals are due", "how much did we make this month", "who has not paid", "show me everything on server X", "suggest a price for a website like this one".
- **He works without any AI company** (2026-12-23). With no `ANTHROPIC_API_KEY`, or when the model can't be reached, he recognises the usual questions by their words (cash, a month or year, who owes, renewals, servers, prices, counts, the asker's own account, a client by name) and answers from the same tools. Nothing leaves the server. What he doesn't recognise, he says so and shows what he can answer. The partners' long-term aim is a model of their own; it would replace the model call in `src/lib/divo.ts` and use the same tools.
- **Questions are saved, and he learns from corrections** (2026-12-23). Each question is kept in `divo_questions` without its answer; a partner sees, corrects and deletes only their own (DIVO → "Your questions are saved"). When he doesn't understand, or the partner says "not what I meant", they pick the meaning: the same words then always mean that, and close wording does too when nothing else explains it. What one partner teaches works for all three, without showing them the question. Deleting the question makes him forget it. This is not AI training; it is the material for training a model later.
- DIVO must answer from the database, never from assumption. If it does not know, it says so.
- The character assets exist separately. v1 needs only the page and the tool layer, with DIVO's name and avatar in the header. The avatar is a compressed WebP, not the raw renders.

### 4.15 Notifications
- An in-app notification list, plus Web Push (requires the PWA to be installed; iOS 16.4+).
- Generated by the daily check (§8).

---

## 5. Data model (Postgres, via Prisma)

Every table has `id` (uuid), `created_at` (timestamptz, default now) and `updated_at`. Every money row also has `created_by` → partners. Money amounts are `numeric(14,2)` and FX rates are `numeric(12,4)`.

**partners** — name, phone, email (unique, login), active_from, active_to
**partner_weights** — partner_id, weight (numeric 6,2), effective_from, effective_to. No overlapping ranges per partner.
**partner_ledger** — partner_id, kind, amount_egp, occurred_on, month_close_id (nullable), expense_id (nullable), note

**clients** — name, company, phone, email, first_work_at, status (active | paused | archived), notes, search_text (normalized)
**engagements** — client_id, type, title, scope_notes, size (small | medium | large, nullable), price, currency, delivered_at, status (lead | offer_sent | in_progress | delivered | cancelled | lost), follow_up_at (offers only), sub_price? and sub_cycle? (the subscription offered; the renewal is made from them on agreeing). lead, offer_sent and lost are offers: never counted as money
**servers** — name, provider, ip, region, monthly_cost, cost_currency, notes
**assets** — client_id, engagement_id?, kind, name, url, server_id?, provider, status (active | suspended | expired), notes
**renewals** — name, vendor, client_id?, asset_id?, engagement_id?, server_id?, renewed_by, cost_amount, cost_currency, client_price, client_currency, cycle, active, notes
**renewal_cycles** — renewal_id, period_start, due_at, status, expense_id?, payment_id?, notified_at?

**wallets** — name, kind, currency, holder_partner_id?, active, opening_balance, opening_on
**payments** — client_id, engagement_id?, renewal_cycle_id?, invoice_id?, wallet_id, amount, currency, fx_rate, amount_egp, received_at, method_note, note
**expenses** — category, payee, amount, currency, fx_rate, amount_egp, paid_at, paid_from_wallet_id?, paid_by_partner_id?, charged_to (month | treasury), renewal_cycle_id?, server_id?, note. Exactly one of paid_from_wallet_id or paid_by_partner_id is set.
**transfers** — from_wallet_id, to_wallet_id, amount, currency, fx_rate, amount_egp, fee, occurred_on, note
**payouts** — partner_id, wallet_id, direction (out = partner takes money | in = partner puts money in), amount, currency, fx_rate, amount_egp, occurred_on, note. Each row also writes a ledger row: `payout` (−) or `deposit` (+).

**treasury_moves** — kind, amount_egp, occurred_on, partner_id?, month_close_id?, expense_id?, note
**treasury_pct** — pct (numeric 5,2), effective_from
**month_closes** — month (date, first day, unique), revenue_egp, expenses_egp, net_egp, treasury_pct, treasury_cut_egp, deficit_egp, distributable_egp, closed_at, closed_by, reopened_at?, reopen_reason?, snapshot (jsonb with every input and output)

**fx_rates** — date (unique), usd_egp (numeric 12,4)

**invoices** — number (unique), year, seq, client_id, engagement_id?, renewal_cycle_id?, currency, issued_at, due_at, status, total, note
**invoice_lines** — invoice_id, description, qty, unit_price, total
**contracts** — client_id, engagement_id?, template_id?, status (draft | sent | signed), file_url, signed_file_url, signed_at
**contract_templates** — name, body (HTML with fields)

**notifications** — kind, entity_type, entity_id, cycle_key, due_at, created_at, read_at. Unique on (kind, entity_id, cycle_key), so there are no duplicates.
**push_subscriptions** — partner_id, endpoint, keys, created_at
**auth_codes** — email, code_hash, expires_at, attempts, used_at
**sessions** — partner_id, token_hash, user_agent, expires_at, last_seen_at
**passkeys** — partner_id, credential_id, public_key, counter, transports, device_name
**divo_questions** — partner_id, text, engine (self | model), topic?, taught_as?, created_at
**audit_log** — partner_id, action, entity_type, entity_id, before (jsonb), after (jsonb), at
**settings** — key (unique), value (jsonb). Keys: base_currency, business (name, address, phone, email, site), renewal_alert_days, invoice_prefix, overdue_grace_days.

**Indexes:** payments(received_at), expenses(paid_at), renewal_cycles(due_at), assets(server_id), assets(client_id), partner_weights(effective_from), partner_ledger(partner_id, occurred_on), treasury_moves(occurred_on).

---

## 6. Business rules (exact)

### 6.1 Currency
- Every money row stores `amount`, `currency`, `fx_rate` (EGP per 1 USD on that date, or 1 for EGP) and `amount_egp`.
- `amount_egp` is stored, not computed on read. Reports sum `amount_egp`.
- For USD rows the rate is pre-filled with the most recent `fx_rates` entry on or before the row's date, and the user can override it.
- Entering a rate for a date that has none saves it to `fx_rates`.

### 6.2 Month close
Run on the last day of month M, or any time after. All amounts are in EGP and computed in piasters.

1. `revenue` = Σ payments.amount_egp where received_at ∈ M
2. `expenses` = Σ expenses.amount_egp where paid_at ∈ M and charged_to = month
3. `net` = revenue − expenses
4. **Repay partner loans first.** If net > 0 and any `loan_to_company` is outstanding, repay it from net, oldest first. `net` is reduced by what was repaid.
5. If net ≥ 0:
   - `treasury_cut` = round(net × treasury_pct(M)). treasury_pct is the effective value; the close screen may override it for M, including to 0.
   - `distributable` = net − treasury_cut
   - partner_share_i = distributable × weight_i / Σ weights, rounded down to the piaster. Leftover piasters go to the treasury.
   - **Deduct treasury loans.** For each partner with an outstanding treasury loan, deduct min(share, outstanding) from their share and return it to the treasury.
   - Write the ledger rows: `share`, plus `treasury_loan_deducted` where it applies.
6. If net < 0, the deficit is covered per §6.3.
7. Before confirming, the close screen shows the upcoming cycle costs and server costs for the next 30 days, so the partners can choose to take less. Taking less is simply not withdrawing — the share stays in the partner balance.
8. Confirming writes `month_closes` with a full snapshot, the treasury moves and the ledger rows, and **locks M**. Locked means no payment or expense dated in M can be created, edited or deleted.
9. **Reopen** needs a reason and reverses that close's rows (as new reversing rows, dated the month's last day). Only the latest closed month can be reopened. Closing it again updates the same close and keeps the earlier close in its history.

**Expenses before or after the split.** Chosen on the close screen for each month. It starts from the latest closed month's choice (`before` when there is none) and is saved in the close's snapshot.

- `before`: the steps above.
- `after`: `treasury_pct` and the shares are cut from the whole `revenue`. The company's share (the cut plus leftover piasters) then pays the month's `expenses`. If something is left, outstanding `loan_to_company` is repaid from it, and the rest stays in the treasury. If the expenses are more than the company's share, the difference is a deficit covered per §6.3; the partners' shares are not reduced.

Transfer fees count as `expenses` of the month the transfer was made in.

**Order.** Month M can be closed only after it has ended, and only when every earlier month with a payment or expense is closed. A closed month's screen shows the figures saved by its close.

### 6.3 Deficits and loans
- **Deficit (net < 0, or, when expenses come after the split, expenses above the company's share).** The treasury covers it (`deficit_cover`) up to its balance. Whatever remains, the close screen requires one or more partners to cover as `loan_to_company`. The close cannot be confirmed until the deficit is fully covered.
- **Treasury loan to a partner.** This is a payout from a wallet plus a `loan_out` treasury move linked to it. It is deducted automatically at every following close until fully repaid (§6.2 step 5): the deduction is a `treasury_loan_deducted` ledger row and a `loan_repaid` treasury move of the same amount.

### 6.4 Cash on hand (home screen)
- **Wallet balance** = opening + payments in + transfers in + partner deposits in − transfers out − fees − expenses out − payouts out. Only rows dated on or after the wallet's opening date count.
- A row may go into a wallet of the same currency, or into an EGP wallet (counted at its `amount_egp`). A USD wallet cannot take an EGP row. A transfer needs both wallets in the same currency.
- **Total cash** = Σ wallet balances. Shown per currency, and as a total in EGP at the latest rate.
- Total cash is then broken down into:
  - **Treasury** = Σ treasury_moves
  - **Owed to partners** = Σ positive partner balances
  - **Free** = total − treasury − owed to partners. This may be negative; if it is, it is shown in red.

### 6.5 Effective dating
`treasury_pct` and `partner_weights` are resolved for a date by finding the row where `effective_from <= date` and (`effective_to` is null or `effective_to > date`). To change a value, set `effective_to` on the current row to the day of the change and insert the new row with `effective_from` = the change date.

### 6.6 Validation
Validation is shared between client and server through one schema per form.

- A USD row must have an fx_rate > 0.
- A renewal with renewed_by = client must have zero cost and zero client_price.
- Business dates may not be in the future for payments, expenses, transfers and payouts.
- Nothing can be dated inside a closed month.
- An expense has exactly one source: a wallet or a partner.
- A payout may not exceed the source wallet's balance.
- A treasury loan may not exceed the treasury balance.

---

## 7. Screens

**Navigation:** four bottom tabs, each with an icon and a text label — الرئيسية (Home), العملاء (Clients), الفلوس (Money), ديڤو (DIVO).

**Home**
- "معانا كام": the total cash, then the breakdown — treasury / owed to partners / free — and the balance of each wallet.
- Due soon: renewal cycles within the alert window, with cost and charge side by side.
- This month at a glance: revenue, expenses, net, and the "close the month" action when M has ended.
- Quick actions: quick sale (primary), add expense, add renewal. Until Phase 2 they are new client (primary), new renewal and servers.

**Clients**
- A searchable list showing name, company, status and outstanding balance, with recently viewed clients on top.
- Client detail: a header (contact, since date, balance), then tabs for engagements, assets, payments, renewals, invoices and contracts.

**Money**
- Period picker at the top.
- Summary cards, then: payments, expenses, transfers, treasury, partner balances, month closes.
- "Add payment" and "Add expense" are always one tap away, in a sticky bar.

**DIVO**
- Full-screen chat. Suggested questions appear as chips on first open.

**Settings** (inside Home, not a fifth tab): partners and weights, treasury %, wallets, currencies and FX, servers, expense categories, contract templates, business details, passkeys on this device.

**Every create/edit form** has its business-date field. It defaults to today and can be set to any past date outside a closed month.

### 7.1 Visual system
- **Dark-first.** The main surface is Digitiva Navy `#0D1426`, and raised surfaces are slightly lighter navy. Paper `#FBFBFB` and white are reserved for primary text, the active state and documents (PDFs are light).
- **Text colours on navy:**
  - Primary text is Paper.
  - Links and blue accents use the support tint `#11A2EB` (≈6.4:1 on navy). Digitiva Blue `#156FAC` (≈3.4:1) is for large elements and fills only.
  - Green `#1BA556` (≈5.7:1) is for positive values and primary actions.
- **Status only:** red for overdue, deficits and negative values, and amber for due soon. These are the only colours added to the brand palette.
- **Fonts:** Cairo for Arabic, Poppins for Latin and numbers. Bold headings, Regular body.
- **Brand graphics:** one graphic element per screen at most (the dot grid or the node network), kept subtle.
- **Contrast:** every state (default, hover, focus, disabled, error) meets WCAG AA.

### 7.2 Interaction rules (from the house UX laws)
- **Speed.** Feedback in under 400 ms: optimistic updates, with a pulse on the changed element instead of a toast.
- **Undo, don't confirm.** Deleting or archiving shows an undo bar for a few seconds. Money rows are soft-deleted and kept in the audit log.
- **One primary action per screen**, in a large thumb-reachable target (Fitts).
- **Few choices** per screen (Hick).
- **Forms:**
  - Optional fields are marked, so required is the default.
  - Format hints are shown up front.
  - Fields are validated inline as the user types.
  - Button labels are descriptive ("سجّل الدفعة", not "Submit").
  - Smart defaults: today's date, the last wallet used, the last USD rate.
- **Edit views** highlight only the changed fields.
- **Tables** reflow into cards on phones.
- **Focus** rings are always visible.
- **Icons** always come with a text label.
- **Motion:** a tapped list item expands in place where it fits; icons crossfade; the screen dims behind a focused sheet. Nothing breaks native iOS overscroll.
- **Loading:** text renders first, images load after.

---

## 8. Background jobs

A daily job at 09:00 Africa/Cairo:

1. Renewal cycles due within the alert window → a notification, with both the cost and the charge side.
2. Renewal cycles overdue → a notification.
3. Invoices unpaid past due_at + grace days (default 14) → a notification.
4. Servers whose monthly cost exceeds what their hosted clients are charged per month → a notification.
5. Clients with no engagement or payment in 90 days → a notification.
6. The previous month is not closed by the 3rd of the month → a notification.

Each notification is created once per item per cycle (unique key), so there are no duplicates.

---

## 9. Auth and security

- **Login** is a 6-digit code sent by email, entered inside the app.
  - Codes are hashed, expire after 10 minutes, and allow 5 attempts.
  - Requesting a code is rate-limited per email and per IP.
  - Only the three partners' emails can log in; each partner can change their own, confirmed by a code sent to the new address. Any other email gets the same neutral response.
- **Passkey (WebAuthn)** is offered after the first successful login, per device, which enables Face ID on iOS. Requires HTTPS on the real domain and iOS 16+.
- **Sessions** use an httpOnly, secure, SameSite=Lax cookie. The token is stored only as a hash, the session lasts 90 days with sliding renewal, and sessions can be revoked from Settings.
- All routes are behind auth, checked in every page and action, not only in the layout. The one public page is a client's private link (Phase 9), on its own subdomain. `robots.txt` disallows everything, every response carries `X-Robots-Tag: noindex`, and there is no analytics.
- **Secrets** live only in `.env` on the server. Never in the repo or the client bundle.
- **Backups:**
  - A nightly `pg_dump` goes to off-server storage with 30-day retention.
  - Secrets (`.env`) are backed up separately from the database dump.
  - A restore is tested once before real data goes in.
- The audit log records every create, update and delete on money rows.

---

## 10. Tech stack

- Next.js (App Router) + TypeScript
- Prisma ORM + Postgres 16
- Tailwind CSS, LTR for English and RTL for Arabic (logical properties); shadcn/ui-style components where useful
- Fonts: Cairo (Arabic) + Poppins (Latin), self-hosted
- Zod schemas shared between client and server
- Email: SMTP (nodemailer) for login codes
- PDFs: HTML → PDF via headless Chromium (Playwright)
- PWA: `manifest.webmanifest` with `display: standalone`, the full icon set (including the Apple touch icon), a service worker for the offline shell, and Web Push via VAPID
- **Hosting:** Docker Compose (app + postgres) on the existing VPS, behind the server's existing nginx as a new server block with a Let's Encrypt certificate. It is isolated from every other site on that server. Nothing is installed on the host beyond Docker if it is missing. The server is inspected read-only before deployment.
- No external AI dependency in v1 beyond the DIVO page's model calls.

---

## 11. Project structure

```
/src/app
  /(auth)/login
  /(app)/page.tsx            → Home
  /(app)/clients, /clients/[id]
  /(app)/money
  /(app)/divo
  /(app)/settings
  /api/...
/src/lib/money.ts            → currency, fx, month close
/src/lib/effective.ts        → effective-dated lookups
/src/lib/auth.ts             → codes, sessions, passkeys
/src/components
/prisma/schema.prisma
/public/manifest.webmanifest, /public/icons
/deploy                      → docker-compose, nginx block, backup script
```

---

## 12. Build phases and acceptance criteria

**Phase 0 — skeleton**
- Private repo, Next.js, Prisma schema with initial migration, the brand theme (navy, Poppins/Cairo, English LTR and Arabic RTL), PWA manifest and icons, email-code login, and the app shell with the four tabs.
- Then deployment: Docker Compose, nginx, HTTPS on the subdomain, backups, and passkeys.
- **Done when:** the app is installed on the iPhone from Safari, opens full screen, login works by email code, and then by Face ID.

**Phase 1 — the core**
- Clients, engagements, servers, assets, renewals with cycles, due soon, search, and backdating on every form. Quick sale moves to Phase 2 because it needs wallets and payments.
- "Mark renewed" moves the renewal to its next cycle (with undo). From Phase 2 the same action also records the cost paid and the charge collected.
- **Done when:** every real client and every asset Digitiva runs can be entered, and each renewal shows its next due date and what it costs and charges.

**Phase 2 — money**
- Quick sale. Wallets with opening balances, payments, expenses, transfers, payouts, FX, treasury, partner weights and balance, month close with locking, and reports.
- Import of the 2026 data workbook. The open questions inside that workbook are answered before import.
- **Done when:** a full past month can be entered with real numbers, and the close matches a manual calculation to the piaster.

**Phase 3 — alerts and documents**
- The daily job, Web Push, invoices and receipts as PDF, and contracts from templates (DigiSpace first).
- **Done when:** a renewal notification arrives on the phone 30 days out, and a contract can be generated, signed and stored against a client.

**Phase 4 — intelligence**
- The DIVO page with its read-only tool layer, and price suggestions from history.
- **Done when:** "معانا كام" and "إيه اللي بيتجدد الشهر الجاي" are answered correctly from live data, and a new engagement shows a price range only when 3 comparables exist.

### After v1 (proposed 2026-12-22)

These can be started in any order, at any time after v1. The questions in each are answered by the partners before building it.

**Phase 5 — expense categories** (built 2026-12-23)
- A Settings screen to add, rename and hide categories (§4.7). A category that is in use is hidden, never deleted, so old expenses keep theirs.
- **Done when:** a new category can be used on an expense straight away, and past reports do not change.

**Phase 6 — WhatsApp messages** (built 2026-12-23)
- A button on a renewal and on an unpaid invoice that opens WhatsApp with the client's number and a ready message: the item, the amount and the date. The partner reads it and presses send; the app never sends by itself.
- The wording is edited in Settings, in Arabic and English.
- **Done when:** a reminder for a real renewal and one for a late payment open in WhatsApp with the correct details.

**Phase 7 — monthly partner report** (built 2026-12-23)
- A PDF for a closed month: revenue, expenses, treasury, and the partner's own share, payouts and balance. Partner accounts stay private (§4.10), so each partner can only produce their own.
- **Done when:** the PDF's figures match the month close and the partner's account to the piaster.

**Phase 8 — possible clients** (built 2026-12-23)
- Follow a person from first contact to price offer to agreed or lost, with the offered price and the next follow-up date. The engagement status `lead` already exists (§5); build on it.
- An agreed offer becomes an engagement without retyping. An offer never counts as revenue.
- Steps (decided 2026-12-23): contacted → offer sent → agreed or lost.
- **Done when:** an offer can be followed to an engagement, and the follow-ups due today are listed.

**Phase 9 — client link** (built 2026-12-23)
- A private link for one client that shows their invoices and upcoming renewals. Read-only, with no login, and it can be switched off at any time. It never shows costs, margins, notes or other clients.
- This changes §13, which leaves a client portal out of v1. It is the first page people outside the company can open, so it needs its own security review.
- Decided 2026-12-23: the link works for one year. The client sees issued and paid invoices with what is left, the PDF of each, upcoming renewals with the price they pay, and their payments (date and amount).
- It lives on its own subdomain (`CLIENT_URL`, `my.digitivaa.com` until the partners pick a name), apart from the app's. That address serves these pages and nothing else, and the app's address never serves them.
- **Done when:** a client opens their link on a phone and sees only their own rows, and a switched-off link shows nothing.

---

## 13. Out of scope for v1

Client portal and client logins (a read-only link came after v1, as Phase 9) · online payments · native apps · inventory · multi-branch · payroll (salaries are recorded as expenses only) · accounting-system integration · automatic bank import · integration with the removed Digitiva Panel.

---

## 14. Seed data required

- Partners: Zeyad, Rawan, Hana, weights 1 : 1 : 1, treasury at 10%. Their login emails come from the environment, not the repo.
- Business details (from the contract and the brand guidelines):
  - Name: ديچيتيفا للحلول البرمجية (Digitiva)
  - Address: طلخا – الدقهلية
  - WhatsApp: 01042430040
  - Email: digitivaa@gmail.com
  - Site: digitivaa.com
- Expense categories (§4.7).
- Nothing else. Real wallets, clients, assets and money are entered by the user, or imported in phase 2.

---

## 15. Open questions

1. ~~USD rate~~ → entered manually, pre-filled with the last rate.
2. ~~First contract template~~ → the DigiSpace license contract.
3. ~~Invoice numbering~~ → `DGV-YYYY-NNNN`.
4. ~~The subdomain, and the SMTP sender for login codes~~ → `os.digitivaa.com`, `digitivaa@gmail.com`.
5. The wallet list and each wallet's opening balance. Needed in phase 2.
6. The questions in the 2026 data workbook. Needed before import.

---

## 16. Website checklist — what applies to this system

| Applies | Adapted | Dropped (public-website concerns) |
|---|---|---|
| Secrets in env · HTTPS only · favicon & PWA icons · alt text · compressed images (DIVO renders → WebP) · load speed · WCAG AA contrast · mobile-first layout · custom 404 · client + server validation · rate limiting on login | robots.txt disallows all + noindex · broken-link check covers in-app links only · "one CTA above the fold" becomes one primary action per screen | Privacy policy · terms · cookie banner · SEO meta · Open Graph/Twitter cards · sitemap · Google Analytics |
