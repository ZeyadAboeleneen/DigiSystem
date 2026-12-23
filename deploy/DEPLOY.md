# Deploying Digitiva OS

Not deployed yet. This is the runbook for that day; the 2026 data is imported right after it, on the real database (below).
The address is **os.digitivaa.com** and login codes are sent from **digitivaa@gmail.com** (decided 2026-12-22).

Before starting, the partners do two things themselves:
1. **DNS:** the domain's DNS is at Hostinger. Add an `A` record: name `os`, value = the server's IP. Check with `nslookup os.digitivaa.com`; certbot fails until it resolves. Add a second `A` record the same way, name `my`, for the clients' private links (`my.digitivaa.com`).
2. **Gmail App Password:** on digitivaa@gmail.com, turn on 2-Step Verification, then create an App Password at myaccount.google.com/apppasswords. It is typed into `.env` on the server only. The normal Gmail password does not work.

What runs: two containers (the app and its own Postgres 16) from `deploy/docker-compose.yml`, behind the
server's existing nginx as one new server block. Nothing else on the server changes. The app is reachable
only through nginx (`127.0.0.1:3100`); the database has no port on the host at all.

## Rules on the server

- **Look before changing anything.** First pass is read-only: `nginx -v`, `ls /etc/nginx/sites-enabled`,
  `docker --version`, `ss -tlnp` (is 3100 free?), `df -h`, `timedatectl`.
- **Never retry SSH in a loop.** fail2ban bans the IP quickly. If a login fails, stop and check the key.
- Install nothing on the host except Docker (and rclone for off-server backups) if missing.

## 1. Get the code and the secrets onto the server

```sh
sudo mkdir -p /opt/digitiva-os && sudo chown "$USER" /opt/digitiva-os
git clone <repo> /opt/digitiva-os && cd /opt/digitiva-os
cp .env.example .env && chmod 600 .env
```

Fill in `.env`:

| Key | Value |
|---|---|
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` (hex only, it goes into a URL) |
| `APP_PORT` | `3100`, or another free port (then change the nginx block too) |
| `PARTNERS` | the three partners' **real** emails |
| `AUTH_SECRET` | `openssl rand -hex 32` |
| `APP_URL` | `https://os.digitivaa.com` exactly. Passkeys break if this is wrong |
| `CLIENT_URL` | `https://my.digitivaa.com`: the clients' own address, for their private links. Must differ from `APP_URL`. Empty turns the links off |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` |
| `SMTP_USER` | `digitivaa@gmail.com` |
| `SMTP_PASS` | the Gmail App Password, 16 letters without spaces |
| `MAIL_FROM` | `Digitiva OS <digitivaa@gmail.com>` |
| `VAPID_*` | `npx web-push generate-vapid-keys` (once; changing them drops every phone's push) |
| `ANTHROPIC_API_KEY` | optional; leave empty and DIVO answers the usual questions by himself |
| `DATABASE_URL`, `STORAGE_DIR`, `CHROMIUM_PATH` | leave; Compose sets them |

## 2. Start it

```sh
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
docker compose -f deploy/docker-compose.yml --env-file .env ps          # app "healthy", migrate "exited (0)"
docker compose -f deploy/docker-compose.yml --env-file .env logs migrate # migrations applied, "seeded: 3 partners"
curl -sI http://127.0.0.1:3100/login | head -1                           # 200
```

## 3. nginx and HTTPS

Follow the four steps at the top of `deploy/nginx-digitiva-os.conf` (subdomain, copy, certbot, `nginx -t`
then reload). The clients' address (`my.digitivaa.com`) needs its own certificate too. Check it:
`curl -sI https://my.digitivaa.com/login | head -1` must say 404. If `nginx -t` fails, do not reload: fix or remove the new file only.

## 4. Backups (before any real data goes in)

1. Off-server storage: `rclone config` to add a remote (Backblaze B2, Google Drive, …).
2. Root's crontab: `30 3 * * * cd /opt/digitiva-os && OFFSITE=<remote:path> sh deploy/backup.sh >> /var/log/digitiva-os-backup.log 2>&1`
3. Run it once by hand and check that the files arrive off-server.
4. **Test a restore once** (spec §9): `sh deploy/restore.sh <db_….dump> <storage_….tar.gz>`, then sign in and check Home.
5. Keep a copy of `.env` somewhere else again (a password manager): it is not in the backups on purpose.

## Importing the 2026 data (once, after the backups work)

Copy `import-2026.json` privately into `/opt/digitiva-os/data/`, run `sh deploy/backup.sh`, then follow
"Importing the 2026 data" in HANDOVER.md, with each command run like this:

```sh
docker compose -f deploy/docker-compose.yml --env-file .env run --rm -v "$PWD/data:/app/data:ro" migrate \
  npm run import:history -- data/import-2026.json --by Rawan        # then again with --write, later with --close
```

## 5. Check on the phone

Sign in with the email code → accept Face ID on Home → sign out → sign in with Face ID. Turn on
notifications in Settings and press "Check now" in Notifications. Make an invoice PDF. Ask DIVO «معانا كام».

## Updating later

```sh
cd /opt/digitiva-os && git pull origin main
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build   # migrations run first, automatically
```

Never reset the database to get past a migration problem. Stop, read the `migrate` logs, and fix the migration.
