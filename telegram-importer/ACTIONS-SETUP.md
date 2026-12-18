# Kho IPA — Telegram importer

## GitHub Actions auto scan (no VPS)

Workflow: `.github/workflows/telegram-auto-scan.yml`

- Runs every 5 minutes and can also be started manually from **Actions → Telegram auto scanner → Run workflow**.
- Each run checks the latest 150 messages for every configured Telegram source. Message IDs are stable, so items already present in the Worker database are skipped.
- Imports supported Telegram attachments to GitHub Releases and records message text, extracted URLs and Telegram source in the Kho IPA Worker.
- Classifies IPA/DEB/TIPA/MobileConfig/DYLIB/APK as **IPA Apps** and archives/source files or link-only posts as **Source Code**.

### One-time GitHub setup

Open **sweep207/khoipa → Settings → Secrets and variables → Actions**.

Add repository **Secrets**:
- `TG_API_ID` — from https://my.telegram.org
- `TG_API_HASH` — from https://my.telegram.org
- `TG_SESSION` — generate locally with `npm run auth`; never commit or share it
- `ADMIN_PASSWORD` — password for the Kho IPA Worker admin login
- `GITHUB_TOKEN` — fine-grained PAT with Contents read/write for this repository (needed to create/upload Release assets)

Add repository **Variables**:
- `ADMIN_API_URL` — deployed Kho IPA Worker URL, e.g. `https://your-worker.workers.dev`
- `TELEGRAM_CHANNELS` — comma-separated usernames or public links, e.g. `iosvn,https://t.me/example`

The Telegram account used for `TG_SESSION` must be able to access each source. For private groups/channels, the account must already be a member. Respect channel rules and only store/share files you have permission to redistribute.

### First scan and ongoing operation

1. Configure the secrets and variables above.
2. Go to **Actions → Telegram auto scanner** and enable workflows if GitHub asks.
3. Click **Run workflow** once to test.
4. Scheduled runs then check the latest 150 messages every 5 minutes.

Important:
- This is periodic polling, not a persistent live connection. GitHub may delay scheduled runs during high load; schedules are not a hard real-time SLA.
- The first run only checks the latest 150 messages per source. The older-history importer remains available for a separate initial backfill.
- GitHub Actions minutes and Release storage/bandwidth are subject to GitHub plan and repository limits. Large files may fail; `MAX_FILE_MB` is capped at 500 MB in this workflow.
- This workflow does not store Telegram credentials in the repository. Keep all credentials in GitHub Actions Secrets.
