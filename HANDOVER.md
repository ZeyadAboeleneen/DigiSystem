# Handover — Digitiva OS

Zeyad and Rawan both work on this repo, from different machines. This file says where the work stands, so whoever picks it up next can carry on without asking.

## The routine (both of us, every time)

1. **Before starting:** `git pull origin main`, then read this file.
2. **After every finished step:** update this file (status, next steps, and a line in the log at the bottom), then commit and `git push origin main`.
3. Never leave work only on your machine. If you stop halfway, push it and say in the log what is unfinished.

The full spec is [DIGITIVA_OS_SPEC.md](DIGITIVA_OS_SPEC.md) (v1.4). This file is only the current state.

---

## Where we are (2026-12-23)

| Phase | State |
|---|---|
| 0 — skeleton (Next.js, Prisma, login by email code, PWA, English/Arabic) | Done |
| 1 — clients, engagements, servers, assets, renewals | Done |
| 2 — money (wallets, payments, expenses, transfers, partners, treasury, month close, reports, quick sale) | Done. The 2026 import is built and tested; it runs on the server's database after deployment |
| 3 — alerts and documents | Done and tested on a local database (2026-12-21). Push on the phone waits for deployment |
| 4 — DIVO and price suggestions | Done. DIVO answers the usual questions by himself, with no AI key (2026-12-23). With a key he uses Claude; **that part is not yet tried with a real one** |
| Passkeys (Face ID sign-in) | Built. Works only on `APP_URL`'s domain over HTTPS (or localhost); real Face ID test after deployment |
| Look and motion (animated intro, new login, polish across the app) | Done 2026-12-22 and checked in the browser at phone size, English and Arabic. Not yet seen on a real phone |
| Deployment to the server | Not done. Step 4 below, once steps 1 to 3 are finished |
| 5, 6, 7 — expense categories, WhatsApp messages, monthly partner report | Done 2026-12-23, tested on a throwaway database |
| Subscriptions inside the sale | Done 2026-12-23, tested on a throwaway database. Needs migration `20261223120000_subscriptions` |
| 8, 9 — possible clients, client link | Done 2026-12-23, tested on a throwaway database and a production build. Needs migration `20261223090000_offers_client_links` and `CLIENT_URL` |

### Next steps: Rawan finishes these, in order

Zeyad asked (2026-12-22) for Rawan to finish everything left in v1. Tick each one here and add a log line when it is done.

- [ ] **1. DigiSpace contract text: put it on the server.** The real contract is now a template on Rawan's machine: `data/contract-digispace.html` (git-ignored, the repo is public). On the server: Settings → Contract templates → the DigiSpace one → replace the text with that file's.
- [ ] **2. DIVO with a real key (optional: he works without one).** Put `ANTHROPIC_API_KEY` in `.env`, ask «معانا كام» and «إيه اللي بيتجدد الشهر الجاي», and compare with Home and Renewals (spec §12). The data behind both answers was checked by hand on 2026-12-21.
- [ ] **3. Before deploying,** the partners do two things: the DNS `A` records for `os.digitivaa.com` and for the clients' links, `my.digitivaa.com` unless they pick another name (Hostinger) and a Gmail App Password for `digitivaa@gmail.com`. Both are explained at the top of [deploy/DEPLOY.md](deploy/DEPLOY.md). Get the three real sign-in emails from Zeyad; they go in the server's `.env` only.
- [ ] **4. Deploy,** following [deploy/DEPLOY.md](deploy/DEPLOY.md), including the backups. The Docker image has never been built yet: the first `docker compose … up --build` on the server is its first build, so read its output.
- [ ] **5. Import the 2026 data** into the server's database: see "Importing the 2026 data" below. The final file is on Rawan's machine. Back up first. The workbook and that file are **never** committed.
- [ ] **6. Enter December 2026's expenses** by hand (the workbook has none).
- [ ] **7. Try it on the real phones.** Sign in with an emailed code (check that it reaches the iCloud address too, and look in junk), install the app from Safari, accept "Use Face ID next time?" on Home, sign out, sign in with Face ID, then turn on notifications. `APP_URL` must be the real `https://` address, or passkeys fail.

When all seven are done, v1 is finished.

### New phases, for after v1

Proposed 2026-12-22; all five are done. What each one covers and when it counts as done: [spec §12](DIGITIVA_OS_SPEC.md), "After v1".

| Phase | What | State |
|---|---|---|
| 5 — expense categories | A screen in Settings to add, rename and hide expense categories | Done 2026-12-23 |
| 6 — WhatsApp messages | A ready message to the client before a renewal, or when a payment is late | Done 2026-12-23. Opening it in the real WhatsApp on a phone not tried yet |
| 7 — monthly partner report | A PDF of each closed month for each partner, with only their own account | Done 2026-12-23 |
| 8 — possible clients | Follow someone from the first price offer to the signed deal | Done 2026-12-23 |
| 9 — client link | A private link where a client sees their invoices and renewals | Done 2026-12-23. Not opened on a real phone yet; the subdomain's name still has to be confirmed |

### Sign-in emails

Each partner changes their own in Settings → Change my email (a code goes to the new address first). From the machine that runs the app, `npm run partner:email` lists them and `npm run partner:email Rawan new@gmail.com` changes one (on the server, in the `migrate` image). `PARTNERS` in `.env` only creates partners who don't exist yet; it never changes an email.

### Small known gaps (not blocking)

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

**On a phone, same Wi-Fi:** in `.env` set `DEV_ORIGINS` to the computer's address on the Wi-Fi (like `192.168.1.14`) and `APP_URL` to `http://<that address>:3001`, run `npx.cmd next dev -H 0.0.0.0 -p 3001` in PowerShell, and open that address on the phone. Face ID, push and installing the app need the real `https://` address, so they wait for deployment.

**Two databases on Zeyad's machine:** `digitiva_os` (test data) and `digitiva_real` (the three partners' real emails, nothing else yet; it is waiting for `data/import-2026.json`). `DATABASE_URL` in `.env` picks one.

Checks before pushing: `npm run typecheck`. Before a big push, also `npm run build`.

## Importing the 2026 data

`scripts/import-history.ts` reads `data/import-2026.json`, made from the workbook with the partners' answers applied. It holds real names and amounts, so `data/` is git-ignored: it is only on Rawan's machine and has to be copied to the server privately. Take a backup first.

**How the past months are counted (the partners' rule):** each partner took 30% of the month's whole income, the company kept 10%, and every expense came out of that 10%. So these months are closed with "expenses after the split". Everything before 2026-12-01 is already settled: nobody is owed anything from it.

1. The file is final: the company held 0 on 2026-12-01, so every wallet's `opening` is 0.
2. `npm run import:history -- data/import-2026.json --by Rawan` checks everything and writes nothing.
3. The same with `--write` imports, in one transaction, and refuses to run twice. Look over the rows in the app.
4. The same with `--close` closes December 2025 to November 2026 with the app's own close, then adds one adjustment per partner ("Settled before the app started") that brings them to zero, and one on the treasury that sets it to what the wallets held. December 2026 stays open.

On the server, commands run in the `migrate` image; see [deploy/DEPLOY.md](deploy/DEPLOY.md).

Choices made in the file: rows have only a month, so they are dated the 1st (the note says so). Invitations with the same first name are separate clients. A payment only creates a job when it is clearly the full price of an invitation; other payments are on the client with no job, because the price isn't recorded.

## Phase 3 map (where things are)

- Daily check: `src/lib/daily-job.ts`. Started by `src/instrumentation.ts` every 15 min → `POST /api/cron/daily` (bearer secret, `src/lib/cron.ts`), which runs once per Cairo day from 09:00. "Check now" on the Notifications page runs it by hand.
- Notification text is written at read time in the reader's language: `src/lib/notify-text.ts`. Push: `src/lib/push.ts`, `public/sw.js`, `src/components/push-toggle.tsx`.
- PDFs: `src/lib/pdf.ts` (Playwright + an installed Chrome/Edge/Chromium, fonts embedded from `@fontsource`). With no browser it serves a printable HTML page instead. Invoice/receipt layouts: `src/lib/documents.ts`. Routes: `/api/pdf/invoice|receipt|contract/[id]`.
- Invoices: `src/lib/invoices.ts` (numbering with an advisory lock, paid status from linked payments), actions in `src/lib/doc-actions.ts`, pages under `/invoices`.
- Contracts: blanks are `{{key}}` or `{{key|Label}}` (`src/lib/contracts.ts`). The filled text is frozen on the contract. Files live in `STORAGE_DIR`, served only through `/api/files/...` behind the login. Worked out, not asked (`src/lib/contract-values.ts`): `{{price_left}}` = `price_total` − `price_paid`, `{{price_…_words}}`, and `{{period_…}}` from one period choice. `{{#if price_left}}…{{/if}}` prints only when something is left; `{{#unless key}}…{{/unless}}` is the opposite; conditions can sit inside each other. An empty `<span class="fill">` prints a clear box to fill by hand. `<div class="compact">` fits a long contract on fewer pages.
- For deployment: the Docker image needs Chromium (`CHROMIUM_PATH`) and a volume for `STORAGE_DIR`.

## Phase 4 map

- Price suggestions: `src/lib/prices.ts` (sold jobs only, same type + size + currency, at least 3, no FX conversion, no interpolation). Shown on the new-job form through `SmartForm`'s `insight` slot and `src/components/price-hint.tsx`.
- DIVO without a key: `src/lib/divo-local.ts`. To teach him a new way of asking, add the words to `INTENTS`; what he says is in `divo.answers` (en + ar). A new kind of question also needs a tool and a `case`. A model of our own would replace the model call in `src/lib/divo.ts`. Questions are saved in `divo_questions` (never the answers), private to the partner who asked; `taught_as` is what he learned from a correction, matched by `learned()`.
- DIVO: tools in `src/lib/divo-tools.ts` (read-only: cash, month, renewals due, who owes, find client, servers, price suggestion). The loop is `src/lib/divo.ts` (server action, `claude-opus-5-5` or `DIVO_MODEL`, server-side refusal fallback on, max 8 tool rounds). The page is `src/components/divo-chat.tsx`; faces are in `public/divo/` (from the DIVO folder's `web/`). The reply starts with a `[[mood:...]]` tag that picks the face and is removed before showing.
- History between questions is sent as plain text only (no thinking blocks), kept in the browser tab's sessionStorage, last 20 turns.

## Phases 5 to 7 map

- **Expense categories:** `src/lib/categories.ts`, screens in `settings/categories`. One setting, `expense_categories`: plain keys, or `{key, en, ar, hidden}` once edited. Expenses store the key, so a rename or hide never touches them. A page that shows category names (or `moneyNote`) must pass its dictionary through `withCategories()` first.
- **WhatsApp:** `src/lib/whatsapp.ts` builds `wa.me` links, `src/components/whatsapp-card.tsx` shows them on a renewal (ours, not yet collected) and on an unpaid invoice (amount = what is left). The app sends nothing. Wording: Settings → WhatsApp messages, setting `whatsapp_messages`; only texts that differ from the i18n defaults are stored. Numbers: Egyptian mobiles, or international with `+` or `00`.
- **Monthly report:** `src/lib/partner-report.ts`, `/api/pdf/month/YYYY-MM`, button on a closed month's page. It is always the signed-in partner's own: the address has no partner in it. Closed months only.

## Phases 8 and 9 map

- **Possible clients:** screens in `offers/`, actions in `src/lib/offer-actions.ts`. An offer is an engagement with status `lead`, `offer_sent` or `lost`; agreeing turns the same row into `in_progress`, sold that day. Anything that adds up jobs must filter by `JOB_STATUS` (`src/lib/schemas.ts`). Follow-ups due show on Home, in the offers list and as a daily alert (`follow_up`).
- **Client link:** `src/lib/client-link.ts` (token, what may be read), `src/lib/client-page.ts` (the page: plain HTML, no script), routes in `src/app/c/`, card on the client's Papers tab. The token comes from `AUTH_SECRET` and the link's id; the database keeps only its hash. `src/proxy.ts` splits the two addresses: `CLIENT_URL` serves `/c/…` only, and `/c/…` is closed on `APP_URL`. Locally it is `http://my.localhost:3000`.
- **To show the client something new,** add its column to the `select` in `clientView()` and think first whether a client may see it.

## Passkeys map

- Server: `src/lib/passkeys.ts` (SimpleWebAuthn; the challenge is kept 5 minutes in a signed httpOnly cookie, so no extra table). The relying party is `APP_URL`'s host. Uses the existing `passkeys` table.
- Screens: "Sign in with Face ID" on the login page, a one-time "Use Face ID next time?" card on Home (per device, remembered in localStorage), and Settings → Face ID & passkeys to add or remove devices. All in `src/components/passkey-buttons.tsx`.
- Checked here: the login button, the server challenge and the cancel path. Not checked: registering and signing in for real (needs a database).

## Look and motion map

- **Intro** (`src/components/intro.tsx`, CSS under "Intro" in `src/app/globals.css`): the hexagon assembles from six clipped copies of the real mark, the name is revealed, brand ribbons sweep across, and the logo flies to the screen's own logo (whatever has `data-intro-target`: Home's header and the login header). It plays **once per app session** (`sessionStorage` key `dgv-intro`; a script in `src/app/layout.tsx` hides it before the first paint on later loads). Tap skips it. It never plays for anyone whose phone asks for reduced motion.
- **Timing:** the whole intro is CSS, so it starts at the first paint. `--intro-delay` (2.25s while the intro plays, 0 after) holds every entrance back until it has finished. Change the timeline in globals.css and that value together.
- **Brand pieces:** `src/components/brand-art.tsx` has the flowing `Waves` (login header) and the `NodeNetwork` (login, Home cash card, intro, 404). Brand rule: one or two such elements per screen, never on the logo. The mark is never redrawn, recoloured or rotated; the intro only moves clipped copies of `public/brand/mark-on-dark.webp`. That file and `name-on-dark.webp` are cut from `logo-on-dark.png` by `npm run icons`.
- **Every app screen** arrives block by block (`src/app/(app)/template.tsx` + `.page-enter` in globals.css: only `translate` and `opacity`, so press effects still work). `src/app/(app)/loading.tsx` shows a shimmering outline while a screen loads. Use `.rise` with `style={{ "--i": n }}` to stagger your own elements.
- **Count-up:** `src/components/count-up.tsx` for big money figures (Home's total and My account). The server renders the real figure first.
- **Login:** gradient header with waves; the code step reshapes the header (`data-login-step` on `<html>`).
- **Tab bar** (`src/components/bottom-nav.tsx`, CSS under "Tab bar"): a floating capsule 16px above the safe area. Outline icons; the active tab shows a filled icon (`src/components/tab-icons.tsx`, drawn on lucide's geometry) and its label, on a raised pill that glides on a spring (stiffness 300, damping 30). Each tab has an "activeness" spring; label widths, icon cross-fades and the pill are all derived from those four numbers, so a tap mid-flight turns it around without a jump. At rest it is plain CSS. Reduced motion: the pill moves instantly. Only the active tab shows its label now (Zeyad's call, 2026-12-22; spec §7 said a label on every tab); every link keeps its name for screen readers.
- **Sticky action bars** (save buttons, DIVO's input, Payment/Expense) use `bottom-above-nav` so they sit just above the floating bar; use it for any new one. It also carries their backdrop down behind the tab bar, so no text peeks between the two.
- **Phone sizes** (Zeyad asked for smaller, balanced screens, 2026-12-22): round icon buttons 40px with a 44px tap area; header pills 40px; main buttons 48px (`h-12`, 15px text); page titles `text-xl`; Home's total `text-3xl`, other big figures `text-2xl`; cards `p-4`. Text inputs keep 16px text, or iPhones zoom in on focus. Home's header is icons only (DIVO, alerts, settings), each with an `aria-label`. Check new screens at 320px wide: nothing may be wider than the screen.

## Testing on a throwaway local database (no credentials needed)

If Postgres is installed but you don't know its password, start a private one in a temp folder:
`initdb -D <tmp>/pgdata -U digitiva -A trust`, then `pg_ctl -D <tmp>/pgdata -o "-p 55432" start`, `psql -h 127.0.0.1 -p 55432 -U digitiva -d postgres -c "create database digitiva_os"`, and set `DATABASE_URL="postgresql://digitiva@127.0.0.1:55432/digitiva_os"` in `.env`. Stop it with `pg_ctl -D <tmp>/pgdata stop` and delete the folder when done.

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
- **Seeing the intro again** while working: run `sessionStorage.removeItem("dgv-intro")` in the browser console and reload. After a hot reload of the root layout, the dev console may say "Encountered a script tag while rendering React component"; that is the intro check, harmless, and gone on a normal load.

- **Every page checks the sign-in itself:** `await requirePartner()` first thing in each `page.tsx`, and in `generateMetadata` when it reads the database. The layout's check is not enough: with a made-up cookie the page's data still came back inside the redirect (found and fixed 2026-12-23).
- **Database connections speak UTC** (`src/lib/db.ts`). Prisma's adapter ignores the time zone, so on a Cairo-time Postgres every expiry was two or three hours late.

## Never

- Commit `.env`, the `.xlsx` data file, or any database dump (`.gitignore` already blocks them; keep it that way).
- Touch or bring back the old Digitiva Panel. It was deleted on purpose.
- Deploy before all phases are done.
- On the servers: look before changing anything, and never retry SSH in a loop (fail2ban bans the IP fast).

---

## Log

Newest first. One line per step: date, who, what, and anything left unfinished.

- 2026-12-23 · Rawan (with Claude) · Details left empty (national IDs, address, role, phone, our signer's name) are now removed from the DigiSpace contract together with their wording; only the signature boxes stay empty. `data/contract-digispace.html` changed again: the server needs this code and the newest copy of the file.
- 2026-12-23 · Rawan (with Claude) · The subscription price in the DigiSpace contract is optional. Left empty, every mention of a subscription or renewal goes, and clause 3 says the contract runs until either side ends it (clause 10): wording by Claude, to be confirmed by the partners. With a subscription the text is unchanged. `data/contract-digispace.html` changed: use the newest copy on the server.
- 2026-12-23 · Rawan (with Claude) · Blanks left empty in a contract print as clear boxes to write in by hand (they were faint dotted lines). Still 2 pages. Style only: the template text did not change.
- 2026-12-23 · Rawan (with Claude) · The real DigiSpace contract is a template: price, amount paid, how the rest is paid, and the subscription's price and period are filled per client; the remainder and the amounts in words are worked out. Contracts print both signatures and page numbers at the foot of each page. Checked word by word against the original (2 pages, same clauses) and through the app. The text itself is not in git: see step 1 above. No migration.
- 2026-12-23 · Rawan (with Claude) · DIVO saves each partner's questions and learns from corrections ("What did you mean?"); a private list at `/divo/questions` to correct or delete them. **After pulling: `npx prisma migrate deploy` (migration `20261223150000_divo_questions`), `npm run db:generate`, restart.** Tested in the browser at phone width, including that one partner can't see or correct another's question. Next for a model of our own: collect real questions for a few months first.
- 2026-12-23 · Rawan (with Claude) · DIVO works with no AI key: he understands the usual questions in Arabic and English by himself and answers from the live data, and he also takes over if the model fails (tested with a dead address). Tested with about 55 questions; totals compared with the database. No migration.
- 2026-12-23 · Rawan (with Claude) · Subscriptions inside the sale (spec §4.2, §4.5): quick sale, new job and offers ask "Is there a subscription?" and create the renewal linked to the job; periods of 1, 2, 3, 6 and 12 months; shorter alert notice for short periods; a job lists its subscriptions and can add one; the renewal form can pick its job; the client's page shows the period. **After pulling, run `npx prisma migrate deploy` and `npm run db:generate`, then restart the app.** All period arithmetic lives in `src/lib/cycles.ts`. Also fixed: tapping "Agreed" twice left an empty page. Tested in the browser (both languages, phone width), alerts included; `tsc` and `next build` pass.
- 2026-12-23 · Rawan (with Claude) · Checked every phase of the spec against the code: all built, except one small item that was missing and is now done: edit screens mark each changed field (§7.2). Pass `edit` to `SmartForm` or `InvoiceForm` on a screen that changes a saved row. What is left is in "Next steps" (deployment, real phones, DIVO's key), and the GitHub repo is still public though §12 says private.
- 2026-12-23 · Rawan (with Claude) · Sign-in emails on a port other than 465 now insist on an encrypted connection. Note for local testing: Avast's mail shield breaks port 465, so set `SMTP_PORT="587"` in `.env.development.local` on a computer that has it. The app must also trust the certificates Windows trusts: `.claude/launch.json` sets `NODE_USE_SYSTEM_CA=1`; when running `npm run dev` by hand, set it yourself. A real code was accepted for sending this way.
- 2026-12-23 · Rawan (with Claude) · Phases 8 and 9 built (map above; run `npx prisma migrate deploy` and `npm run db:generate`, add `CLIENT_URL` to `.env`). The partners chose four steps, a one-year link, and a separate subdomain for clients. Tested on a production build: 65 security checks of the link (other clients' rows, costs, notes, wallets, drafts, void invoices, expired and switched-off links, the app closed on the clients' address) and an offer followed to a job on screen. Three older faults found and fixed on the way: pages leaked data to a made-up session cookie; expiry times were hours late on a Cairo-time database; the daily check crashed and phone notifications never sent with VAPID keys set (web-push 4 changed its exports), now tested with a real encrypted send to a local receiver. Left: the subdomain's name, its DNS record and certificate, and a try on real phones.

- 2026-12-23 · Rawan (with Claude) · Phases 5, 6 and 7 built (map above), no migration needed. Tested on a throwaway database with the 2026 import: all 36 reports (12 months × 3 partners) match the month closes and ledgers to the piaster and show nothing of another partner; an open month gives 404; categories added, renamed, hidden, duplicate and last-one refused; messages checked in both languages. Also fixed: a form submitted before the page finished loading was refused (500), because `Referrer-Policy: no-referrer` made browsers send `Origin: null`; now `same-origin`. Typecheck and `next build` pass. Not tried: real WhatsApp on a phone. Phases 8 and 9 wait for the partners' answers. The seven v1 steps are still open; `os.digitivaa.com` still has no DNS record.

- 2026-12-22 · Zeyad (with Claude) · Everything left in v1 is now one ordered checklist for Rawan ("Next steps" above), and five ideas are written as Phases 5 to 9, here and in the spec (v1.5). No code changed. Since Rawan has the import file and does the import on the server, sending it to Zeyad (line below) is only needed if he wants to see the real data on his machine before then.

- 2026-12-22 · Zeyad (with Claude) · Partners can change their sign-in email (screen and `npm run partner:email`), tested on the test database. The seed no longer adds a fourth partner after an email change (it looked partners up by email only, and runs on every deploy). Codes are printed in the terminal when `SMTP_PASS` is empty (in production that is an error, as before). Builds no longer copy the workbook, `data/`, `storage/` or `backups/`. The app runs on Zeyad's Wi-Fi for trying on a phone, on a new empty database with the real emails. Unfinished: **Rawan, please send `data/import-2026.json` to Zeyad privately** (not through the repo); the workbook alone can't replace it, because your confirmed corrections are only in that file.

- 2026-12-22 · Zeyad (with Claude) · Phone sizing pass: Home's header was wider than the screen, so it is now icons only (DIVO's face, alerts with a count, settings); buttons, titles, figures, cards, DIVO's header, login and the tab bar brought down to one balanced scale; Money's shortcuts four to a row; client tabs no longer touch. Measured at 320px: 18 screens in English and 3 in Arabic, none wider than the screen; looked at in both languages at 320 to 390px. Typecheck and `next build` pass. Not seen on a real phone.

- 2026-12-22 · Zeyad (with Claude) · Floating bottom tab bar (from Zeyad's reference video and spec): capsule above the safe area, filled icon + label on the active tab, spring pill (300/30) with cross-fading icons and labels, optimistic move on tap. Sticky action bars moved above it. Checked at phone size in English and Arabic: pill path sampled every frame (no step over 24px), interrupted taps turn around smoothly, the pill stays put through a language switch. Typecheck and `next build` pass. Reduced motion not checked live (the pane can't emulate it).

- 2026-12-22 · Zeyad (with Claude) · New look and motion, inspired by a login-animation reel but in Digitiva's identity: an animated intro on app launch (hexagon assembles from its facets, name reveal, blue–green ribbons, logo flies into place), a new login (gradient header with node network and flowing waves that change on the code step), screens that arrive block by block, a loading outline, a springy nav pill, count-up totals on Home, brand accents on headers, a branded 404 and offline page. Checked at phone size in English and Arabic; typecheck and `next build` pass. Not checked: a real phone, and reduced motion (the browser pane can't emulate it; the CSS and the startup check cover it).

- 2026-12-22 · Zeyad (with Claude) · Pulled Rawan's work (`a47d6a4`) on Zeyad's machine: `npm install`, both new migrations applied to the existing local database, seed re-run, typecheck and `next build` pass, and Home, Invoices and DIVO open with the old Phase 2 test data intact. No code changed.

- 2026-12-22 · Rawan (with Claude) · Deploy fix: Compose now sets `STORAGE_DIR` and `CHROMIUM_PATH` itself. The value copied from `.env.example` would have kept contracts outside the storage volume and the backups. Rawan is doing the deployment; the ready-to-fill env file is on Rawan's machine only (`.env.local`, git-ignored; on the server it must be named `.env`).

- 2026-12-22 · Rawan (with Claude) · Partner accounts are now private (spec v1.4, §4.10): pages, forms, server actions and DIVO only reach the signed-in partner's own account, and shared screens show "Another partner". New Settings → Business details screen (edit, plus extra lines), printed on documents. Removed two wrong November rows from the import file (on Rawan's machine only) and re-ran the whole import on a throwaway database: all checks pass, partners and treasury end at zero. Tested by signing in as different partners and trying to read, edit and restore someone else's rows: all refused.

- 2026-12-22 · Rawan (with Claude) · Partner accounts completed: "My account" on Home, and on each partner's page how the balance adds up, this month's share so far, and company money held in their own accounts. Settings can sign out all other devices (spec §9, was missing). Notes the app writes ("Close 2026-11") now show in the reader's language. Tested as all three partners on a throwaway database, including one who owes money. All partners can still see each other's accounts, as the spec says (§1). Deployment waits for the DNS record, the Gmail App Password, the partners' emails and SSH access.

- 2026-12-22 · Rawan (with Claude) · Address (`os.digitivaa.com`) and login-code sender (`digitivaa@gmail.com`) decided and written into `deploy/` and the spec. Nothing deployed. `os.digitivaa.com` has no DNS record yet.

- 2026-12-22 · Rawan (with Claude) · Opening money on 2026-12-01 confirmed as 0. `data/import-2026.json` is final and ran end to end on a throwaway database: partners and treasury at zero, cash equals December's income. Left: the real run, after deployment, and entering December's expenses (the workbook has none).

- 2026-12-22 · Rawan (with Claude) · Month close now asks whether expenses come off before or after the split (spec v1.3, §6.2); it remembers the last choice. New treasury move kind `expenses` (migration `20261222180000_expenses_after_split`: run `npx prisma migrate deploy` and `npm run db:generate`). The import uses "after" for the past months, so December 2026 starts on "after". Tested on throwaway databases: both ways, loans, shortfalls, reopening, older closes, the screen in both languages, and the import again. This settles the open decision in the line below. Unfinished: the wallets' real balances on 2026-12-01.

- 2026-12-22 · Rawan (with Claude) · Import changed to the partners' real rule for past months (30% of income each, 10% to the company, all expenses out of the 10%, all settled before December 2026). Tested again on a throwaway database: every month splits 30/30/30/10, partners end at zero, treasury equals the opening money. Unfinished: the wallets' real balances on 2026-12-01, the real run after deployment, and **a decision**: from December 2026 the app still takes expenses off before the split (spec v1.1, §6.2), which is not how the partners did it until now.

- 2026-12-22 · Rawan (with Claude) · 2026 data import built (`scripts/import-history.ts`, `npm run import:history`). Rawan answered the workbook's questions: past months are recalculated and closed like any other. Tested on a throwaway database: every month matches the workbook's summary plus the confirmed corrections, the 12 closes match a hand calculation, a second import and an altered file are refused. (Changed the same day, see the line above.)

- 2026-12-22 · Rawan (with Claude) · Contract blanks can be optional (`{{key?|Label}}`); "additional terms" in the starter DigiSpace template now is. A database seeded before today keeps its old template text: add the `?` in Settings → Contract templates. Fixed: month close, alerts and passkeys showed the previous day for anything done just after midnight in Cairo (use `formatMoment` for timestamps, `formatDate` for business dates); the Treasury page now looks up its % by the Cairo day. Tested on a throwaway database, including that the Shares screen refuses a closed month.

- 2026-12-21 · Rawan (with Claude) · Deployment files in `deploy/` + `.dockerignore` (nothing deployed). Ran the production build (`next build` standalone, `NODE_ENV=production`) on a throwaway database with a local mail catcher: sign-in by emailed code, all main screens, invoice PDF. Fixed two production-only bugs found that way: PDFs silently came back as web pages (playwright-core files missing from the standalone bundle; now included in `next.config.ts`), and a missing or failing mail server crashed the sign-in page (now shows "the email couldn't be sent"). Not tested: building the Docker image itself.

- 2026-12-21 · Rawan (with Claude) · Shares screen (Money → Partners → Shares): treasury % and partner weights, changed from a chosen month that isn't closed; old weight rows are closed and new ones opened, never edited; audited. Home's close reminder now points to the oldest open month with money in it. Tested on a throwaway database (split from January applied, December untouched, bad input refused). Not tested: the "month is closed" refusal on this screen.

- 2026-12-21 · Rawan (with Claude) · Tested Phases 3–4 and part of passkeys on a throwaway local database with test data: daily check (4 correct alerts, no duplicates on re-run), invoice create/edit/PDF (en + ar)/payment → Paid, receipt PDF, contract from template → PDF (typed HTML escaped) → signed upload (private without login), price hints (median/range/latest/renewal; "not enough data" under 3; cancelled jobs ignored), every DIVO tool against hand-checked numbers, DIVO's "not connected" message, code login. Fixed: DIVO images were blocked by the login proxy (`divo/` now excluded), the invoice form listed every client's renewals (now only the chosen client's). Not tested: a real DIVO chat (no API key), adding a passkey (needs a real device prompt).

- 2026-12-21 · Rawan (with Claude) · Passkeys: Face ID sign-in on the login page, offer on Home after a code login, Settings → Face ID & passkeys (add/remove). Typecheck and `next build` pass; login button and challenge checked in the browser. Full add/sign-in not tested (no database here).

- 2026-12-21 · Rawan (with Claude) · Phase 4 built: price suggestions on the new-job form (3+ comparables or "not enough data"), DIVO chat page with read-only tools over the live data, moods and suggested questions, «Ask DIVO» button on Home, `ANTHROPIC_API_KEY` in `.env.example`, `@anthropic-ai/sdk` added. Typecheck and `next build` pass. Not run against a database or the real API yet (no Postgres credentials or API key on this machine).

- 2026-12-21 · Rawan (with Claude) · Phase 3 finished in code: translations (en + ar), invoice screens (list, new, edit, detail, void with undo), contract screens (pick template, fill blanks, PDF, mark sent, upload signed copy), contract templates in Settings, a "Papers" tab on each client, links from Money and Settings. Typecheck and `next build` pass; the Arabic contract PDF was rendered and checked. Not yet run against a database (no Postgres credentials on this machine).
- 2026-12-21 · Rawan (with Claude) · **Phase 3 half done, on branch `wip/phase3` (not main, it does not typecheck yet).** Done: migration `20261222090000_phase3_alerts_documents`, daily job (`src/lib/daily-job.ts`, run by `src/instrumentation.ts` → `/api/cron/daily` at 09:00 Cairo), notifications page + home bell, Web Push (`src/lib/push.ts`, `public/sw.js`, `push-toggle.tsx`; needs VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in .env, make them with `npx web-push generate-vapid-keys`), PDF engine (`src/lib/pdf.ts`, Playwright + local Chrome/Edge or CHROMIUM_PATH), invoice/receipt HTML (`src/lib/documents.ts`), PDF routes, invoice + contract server actions (`src/lib/doc-actions.ts`), storage (`STORAGE_DIR`), contract templates lib and a **starter** DigiSpace template (`src/lib/contract-template-digispace.ts`, the real contract text was not found, replace it). Left: the i18n keys (en + ar) for `notifications`, `invoices`, `receipts`, `money.payment.fields.invoice`, new `errors` keys; pages `/invoices`, `/invoices/new`, `/invoices/[id]`, `/contracts/new`, `/contracts/[id]`, `/settings/templates`; a Documents tab on the client page; links from Money and Settings; then typecheck, test against a DB, merge to main. Not tested against a database yet (no .env on this machine).
- 2026-12-21 · Zeyad (with Claude) · Added this handover file and the pull/handover/push routine. Phase 3 has not started.
- 2026-12-21 · Zeyad (with Claude) · Phase 2 money finished, tested by hand (two months closed and checked to the pound), pushed as `5096068`. Spec updated to v1.2.
- 2026-12-21 · Zeyad (with Claude) · Phase 1 finished, English made the main language (`ab38492`).
- 2026-12-21 · Zeyad (with Claude) · Phase 0 skeleton (`ef11733`).
