# Deployment (Windows, PowerShell)

## 1. Put the code in your repo
If your local folder matches GitHub (v0.6.1), unzip over it, then remove the two files that must go:
```powershell
git rm pnpm-lock.yaml public/llms.txt
Remove-Item -Recurse -Force node_modules, .next -ErrorAction SilentlyContinue
npm ci
npm run verify
```

### If you have a newer local copy (v0.7–v0.13)
Do **not** unzip over it: that would undo your newer work. Merge instead. Start with everything committed.
```powershell
git switch -c editorial 17fdf3b
git am --3way path\to\launchlayer-v0.15.patch
git switch main
git merge editorial
```
Expect conflicts in `package.json`, `package-lock.json`, `Header.tsx`, `Footer.tsx`, `page.tsx` and `next.config.ts`. Keep both sides. For the lock file, delete it and run `npm install`. Then run `npm run verify`.

## 2. Try it locally, no accounts needed
```powershell
Copy-Item .env.example .env.local   # skip if you already have one
```
Set `LOCAL_STUDIO=1`, run `npm run dev`, open http://localhost:3000/studio.

## 3. Vercel environment variables
| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SITE_URL=https://www.launchlayer.me` | Correct canonicals. **Your live site currently says `launchlayer.example.com`** |
| `NEXT_PUBLIC_FIREBASE_*` | Accounts and the demand board (as before) |
| `FIREBASE_SERVICE_ACCOUNT` | Studio, articles, Ask, maker claims |
| `CRON_SECRET` | Scheduled publishing |
| `INDEXNOW_KEY` | Notifying Bing and others |
| `GSC_SITE_URL`, `BING_WEBMASTER_API_KEY` | Search data |
| `ANTHROPIC_API_KEY` or another provider | AI briefs and drafts |
| `RAZORPAY_*`, `PAYPAL_*`, `BILLING_*` | Payments. See [PAYMENTS.md](PAYMENTS.md) |
| `WEB_RISK_API_KEY` | Checking posted links against Google's threat list |
| `NEXT_PUBLIC_ADSENSE_CLIENT`, `_SLOT_TOOL`, `_SLOT_TASK`, `_SLOT_ARTICLE` | Ads |

`NEXT_PUBLIC_*` values are fixed at build time, so redeploy after changing them.

## 4. Domain
Vercel → Domains: make `www.launchlayer.me` primary and redirect `launchlayer.me` to it. If you prefer the apex, reverse both and change `NEXT_PUBLIC_SITE_URL` to match.

## 5. Database
No Firestore rule or index changes are needed: new collections are server-only and blocked by default. Existing staff roles work. The five newer roles (manager, finance, community, support, developer) work in Operations, not on the older Admin page, because `firestore.rules` does not know them.

## 6. Create the company admin
No password is in the code. Yours is typed at a hidden prompt and goes straight to Firebase.
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\secure\launchlayer-service-account.json"
npm run admin:create -- --email kartikeyamishra099@gmail.com --username kartikeyahere --role superadmin
```
In automation, use `ADMIN_EMAIL`, `ADMIN_USERNAME` and `ADMIN_PASSWORD` from a secret manager. Add others in Operations → Team.

## 7. After deploying
```powershell
curl.exe -s https://www.launchlayer.me/robots.txt
npm run check:mcp -- https://www.launchlayer.me
```
1. Sign in as staff → Studio → Search health → **Check all pages**. Fix anything marked Error.
2. Submit `https://www.launchlayer.me/sitemap.xml` in Search Console and Bing Webmaster Tools.
3. Search Console → Settings → Users: add the service account's email (`client_email` in the key file) as a restricted user. In Google Cloud, enable the "Google Search Console API".

## Rollback
Vercel → Deployments → previous deployment → Promote. New collections are additive, so the old version ignores them.

## Continuous checks
`.github/workflows/ci.yml` runs an audit of packages, lint, types, tests, the build and the SEO audit on each push. In GitHub → Settings → Branches, make **check** required. Vercel still does the deploying.

## Watching it
`/api/health` says `ok` when the database works and answers 503 when it fails. `degraded` means `FIREBASE_SERVICE_ACCOUNT` is not set. Point an uptime monitor at it. Server errors are in Operations → Developer and in Vercel's logs.

## Backup and restore
A copy to your computer, for a small database:
```powershell
npm run backup
npm run backup:restore -- backups\FILE.json --to YOUR-TEST-PROJECT          # shows what it would do
npm run backup:restore -- backups\FILE.json --to YOUR-TEST-PROJECT --write  # does it
```
Tested on a local test database only: 3 documents, nested collections and dates came back intact. Practise on a separate Firebase project before you need it.

For a larger database, use Google's own backups:
Turn on daily backups (a paid Firestore feature, so check the price first):
```powershell
gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=7d
```
Restore into a **new** database and test it before relying on it.
