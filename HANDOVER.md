# Handover — Digitiva OS

Zeyad and Rawan both work on this repo, from different machines. This file says where the work stands, so whoever picks it up next can carry on without asking.

## The routine (both of us, every time)

1. **Before starting:** `git pull origin main`, then read this file.
2. **After every finished step:** update this file (status, next steps, and a line in the log at the bottom), then commit and `git push origin main`.
3. Never leave work only on your machine. If you stop halfway, push it and say in the log what is unfinished.

The full spec is [DIGITIVA_OS_SPEC.md](DIGITIVA_OS_SPEC.md) (v1.2). This file is only the current state.

---

## Where we are (2026-12-21)

| Phase | State |
|---|---|
| 0 — skeleton (Next.js, Prisma, login by email code, PWA, English/Arabic) | Done |
| 1 — clients, engagements, servers, assets, renewals | Done |
| 2 — money (wallets, payments, expenses, transfers, partners, treasury, month close, reports, quick sale) | Done, except the 2026 data import |
| 3 — alerts and documents | Built, builds clean. **Not yet tested against a database or on the phone** (see below) |
| 4 — DIVO and price suggestions | **Next** |
| Deployment to the server | **Last**, after everything else. Do not deploy before that. |

### Next steps, in order

1. **Test Phase 3 on a real database** (whoever has Postgres set up):
   - `npx prisma migrate deploy`, `npm run db:generate`, `npm run db:seed` (the seed adds the starter DigiSpace template).
   - Add `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` to `.env` (`npx web-push generate-vapid-keys`).
   - Try: a renewal due in 30 days → Notifications → "Check now" shows it. Make an invoice, open its PDF, record a payment toward it → it turns Paid. Make a contract from the template, open the PDF, upload a signed photo.
   - Push on the phone can only be tested after deployment (needs HTTPS + the installed PWA).
   - **Replace the DigiSpace template's wording** with the real signed contract (Settings → Contract templates). The one in the app is a starter text; the original wasn't on Rawan's machine.
2. **Phase 4 — DIVO**: chat page with a read-only tool layer over the data, and price suggestions that only show with 3 or more comparable past jobs (spec §4.13, §4.14).
3. **Passkeys** (Face ID login after the email code).
4. **Import the 2026 data** from `Digitiva_2026_Data.xlsx` once its open questions are answered (spec §15). The file is **never** committed.
5. **Deployment, last:** Docker Compose behind the server's existing nginx, the subdomain, SMTP for login codes, the partners' real emails, backups.

### Small known gaps (not blocking)

- There is no screen to change partner weights yet. They are seeded 1 : 1 : 1 and live in the `partner_weights` table.
- Home only reminds you to close **last** month. If an older month is still open, the reminder does not show. Use Money → Month close.
- In the partner history, reversal rows from a reopen made before 2026-12-21 are dated the 1st of the month. New ones are dated the month's last day. This only affects old local test data.

---

## Running it on your machine

You need Node 22.12 or newer (this machine uses 22.14) and PostgreSQL (any recent version).

1. `npm install`
2. Copy `.env.example` to `.env` and fill it in:
   - `DATABASE_URL`: your local Postgres.
   - `PARTNERS`: the three partners as `Name:email`. Use test emails locally.
   - `AUTH_SECRET`: any long random string (`openssl rand -hex 32`).
   - Leave `SMTP_HOST` empty. The login code is then printed in the dev server's terminal instead of being emailed.
3. `npx prisma migrate deploy`, then `npm run db:generate`, then `npm run db:seed`
4. `npm run dev`, open the app, log in with your partner email, and take the code from the terminal.

Checks before pushing: `npm run typecheck`. Before a big push, also `npm run build`.

## Phase 3 map (where things are)

- Daily check: `src/lib/daily-job.ts`. Started by `src/instrumentation.ts` every 15 min → `POST /api/cron/daily` (bearer secret, `src/lib/cron.ts`), which runs once per Cairo day from 09:00. "Check now" on the Notifications page runs it by hand.
- Notification text is written at read time in the reader's language: `src/lib/notify-text.ts`. Push: `src/lib/push.ts`, `public/sw.js`, `src/components/push-toggle.tsx`.
- PDFs: `src/lib/pdf.ts` (Playwright + an installed Chrome/Edge/Chromium, fonts embedded from `@fontsource`). With no browser it serves a printable HTML page instead. Invoice/receipt layouts: `src/lib/documents.ts`. Routes: `/api/pdf/invoice|receipt|contract/[id]`.
- Invoices: `src/lib/invoices.ts` (numbering with an advisory lock, paid status from linked payments), actions in `src/lib/doc-actions.ts`, pages under `/invoices`.
- Contracts: blanks are `{{key}}` or `{{key|Label}}` (`src/lib/contracts.ts`). The filled text is frozen on the contract. Files live in `STORAGE_DIR`, served only through `/api/files/...` behind the login.
- For deployment: the Docker image needs Chromium (`CHROMIUM_PATH`) and a volume for `STORAGE_DIR`.

## Gotchas

- **This Next.js is version 16.** `proxy.ts` replaces middleware, `params` and `searchParams` are Promises, and the docs are in `node_modules/next/dist/docs/`. Read them before guessing (see [AGENTS.md](AGENTS.md)).
- **Prisma 7.** The client is generated into `src/generated/prisma` (not committed); import from `@/generated/prisma/client`. After a schema change, run `npm run db:generate` **and restart the dev server**, or it keeps the old client.
- **New migration.** `prisma migrate dev` can fail where there is no interactive terminal. Instead:
  1. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > prisma/migrations/<timestamp>_<name>/migration.sql`
  2. Delete the "Loaded Prisma config" line at the top of that file.
  3. `npx prisma migrate deploy`
- Never reset the database to get past a migration problem.
- **Money is integer piasters** in all calculations (`src/lib/money.ts`). Never add money as floats.
- **One rule must always hold:** cash in wallets = treasury + what is owed to partners + free. If a change breaks it, the change is wrong.
- **Text:** every word on screen comes from `src/i18n/en.ts` and `src/i18n/ar.ts`. Add every key to both. English is the main language.

## Never

- Commit `.env`, the `.xlsx` data file, or any database dump (`.gitignore` already blocks them; keep it that way).
- Touch or bring back the old Digitiva Panel. It was deleted on purpose.
- Deploy before all phases are done.
- On the servers: look before changing anything, and never retry SSH in a loop (fail2ban bans the IP fast).

---

## Log

Newest first. One line per step: date, who, what, and anything left unfinished.

- 2026-12-21 · Rawan (with Claude) · Phase 3 finished in code: translations (en + ar), invoice screens (list, new, edit, detail, void with undo), contract screens (pick template, fill blanks, PDF, mark sent, upload signed copy), contract templates in Settings, a "Papers" tab on each client, links from Money and Settings. Typecheck and `next build` pass; the Arabic contract PDF was rendered and checked. Not yet run against a database (no Postgres credentials on this machine).
- 2026-12-21 · Rawan (with Claude) · **Phase 3 half done, on branch `wip/phase3` (not main, it does not typecheck yet).** Done: migration `20261222090000_phase3_alerts_documents`, daily job (`src/lib/daily-job.ts`, run by `src/instrumentation.ts` → `/api/cron/daily` at 09:00 Cairo), notifications page + home bell, Web Push (`src/lib/push.ts`, `public/sw.js`, `push-toggle.tsx`; needs VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in .env, make them with `npx web-push generate-vapid-keys`), PDF engine (`src/lib/pdf.ts`, Playwright + local Chrome/Edge or CHROMIUM_PATH), invoice/receipt HTML (`src/lib/documents.ts`), PDF routes, invoice + contract server actions (`src/lib/doc-actions.ts`), storage (`STORAGE_DIR`), contract templates lib and a **starter** DigiSpace template (`src/lib/contract-template-digispace.ts`, the real contract text was not found, replace it). Left: the i18n keys (en + ar) for `notifications`, `invoices`, `receipts`, `money.payment.fields.invoice`, new `errors` keys; pages `/invoices`, `/invoices/new`, `/invoices/[id]`, `/contracts/new`, `/contracts/[id]`, `/settings/templates`; a Documents tab on the client page; links from Money and Settings; then typecheck, test against a DB, merge to main. Not tested against a database yet (no .env on this machine).
- 2026-12-21 · Zeyad (with Claude) · Added this handover file and the pull/handover/push routine. Phase 3 has not started.
- 2026-12-21 · Zeyad (with Claude) · Phase 2 money finished, tested by hand (two months closed and checked to the pound), pushed as `5096068`. Spec updated to v1.2.
- 2026-12-21 · Zeyad (with Claude) · Phase 1 finished, English made the main language (`ab38492`).
- 2026-12-21 · Zeyad (with Claude) · Phase 0 skeleton (`ef11733`).
