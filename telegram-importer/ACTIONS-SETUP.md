# Kho IPA — Telegram importer

## Automatic Telegram scanning with GitHub Actions

Workflow: `.github/workflows/telegram-auto-scan.yml`

- Runs every 5 minutes and can also be started manually from **Actions → Telegram auto scanner → Run workflow**.
- Each run checks the latest 150 messages for every configured Telegram source. Existing message IDs in the Kho IPA database are skipped.
- Imports supported Telegram attachments to GitHub Releases, captures post text, external URLs and attached preview images, and records the Telegram source.
- Classifies IPA/DEB/TIPA/MobileConfig/DYLIB/APK as **IPA Apps**. Archives, source files and link-based posts are classified as **Source Code**.

### One-time GitHub setup

Open **sweep207/khoipa → Settings → Secrets and variables → Actions**.

Add repository **Secrets**:
- `TG_API_ID` — from https://my.telegram.org
- `TG_API_HASH` — from https://my.telegram.org
- `TG_SESSION` — generate locally with `npm run auth`; never commit or share it
- `ADMIN_PASSWORD` — password for the deployed Kho IPA Worker admin login

Add repository **Variables**:
- `ADMIN_API_URL` — deployed Kho IPA Worker URL, e.g. `https://your-worker.workers.dev`
- `TELEGRAM_CHANNELS` — comma-separated usernames or Telegram links, e.g. `iosvn,https://t.me/example`

The workflow uses its built-in `GITHUB_TOKEN` to upload release assets; no separate GitHub PAT is required. Repository Actions permissions must allow workflows to run and create releases.

The Telegram account used for `TG_SESSION` must be able to access each source. For private groups/channels, the account must already be a member. Respect channel rules and only store/share files you have permission to redistribute.

### First scan and ongoing operation

1. Configure the secrets and variables above.
2. Open **Actions → Telegram auto scanner** and enable workflows if GitHub asks.
3. Click **Run workflow** once to test.
4. Scheduled runs then check the latest 150 messages every 5 minutes.

Important:
- This is periodic polling, not a persistent live connection. GitHub may delay scheduled runs during high load; schedules are not a hard real-time SLA.
- The first run checks only the latest 150 messages per source. Use the existing history importer separately if you need to backfill older posts.
- GitHub Actions minutes and Release storage/bandwidth are subject to GitHub plan and repository limits. Files over 500 MB are not downloaded by this workflow; large files may fail.
- Credentials stay in GitHub Actions Secrets, never in the repository.
