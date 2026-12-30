# Deployment (Windows, PowerShell)

## 1. Put the code in your repo
Your `main` (commit `45eecc3`, "fifth commit") does not build: v0.15 was unzipped over newer files. The patch starts from exactly that commit, repairs it, and removes the files that must go.
```powershell
git switch main
git pull
git switch -c v0.20
git am --3way "$HOME\Downloads\launchlayer-v0.20.patch"
Remove-Item -Recurse -Force node_modules, .next -ErrorAction SilentlyContinue
npm ci
npm run verify
```
If `git am` stops, run `git am --abort` and check that `git log -1` shows `45eecc3`.

**Using the zip instead:** unzip into a *new* folder, never over the old one.

**Older versions of your v0.7–v0.13 files:** in VS Code open a file, then the Timeline panel in the Explorer. Local History may still hold the version from before the overwrite.

## 2. Try it locally, no accounts needed
```powershell
Copy-Item .env.example .env.local   # skip if you already have one
```
Set `LOCAL_STUDIO=1`, run `npm run dev`, open http://localhost:3000/studio.

## 3. Put it on Firebase App Hosting
This replaces Vercel. Your site stays up on Vercel until step 4, so nothing breaks while you set this up.

**What it costs.** The project must be on the pay-as-you-go Blaze plan, with a card. Free each month: 10 GB of traffic, 2 million requests, 180,000 server-seconds and 2,500 build-minutes. After that, traffic is $0.15 to $0.20 a GB. Prices from Google's page, read on 30 December 2026: https://firebase.google.com/docs/app-hosting/costs

| Decision in `apphosting.yaml` | Why |
|---|---|
| No server runs when nobody is here | An idle site costs nothing |
| A free timer opens the site every 10 minutes | Makes a slow first visit rare, without the price of a permanent server (about $13 a month, or more in Singapore) |
| At most 5 servers | A limit on the bill. Each handles 80 requests at once |
| Google's network keeps public pages for 5 minutes | Fast far from the server, and most visits never reach it |
| Region: Singapore | The nearest to India that App Hosting offers. Taiwan is a little cheaper per second and further away |

**First, protect yourself from a surprise bill.** Google Cloud → Billing → Budgets & alerts → create a budget of ₹500 with emails at 50, 90 and 100%. This warns you. It does not stop spending.

### 3a. Create it
Use the same Firebase project your accounts and data are in now.
```powershell
npx firebase-tools login
npx firebase-tools use --add                  # pick your project
npx firebase-tools apphosting:backends:create --backend launchlayer --primary-region asia-southeast1
```
When it asks for a web app, choose the one your site uses now. That fills in every `NEXT_PUBLIC_FIREBASE_*` value by itself. If it offers to connect GitHub you can say yes: then each push to `main` goes live. If not, use 3c.

### 3b. The secret for the timers
```powershell
-join ((48..57)+(97..122) | Get-Random -Count 32 | % {[char]$_})     # copy what this prints
npx firebase-tools apphosting:secrets:set CRON_SECRET                 # paste it, say yes to giving the backend access
```
Do this **before** the first deployment, or it stops. Do the same for any other secret, then remove the `#` from its lines in `apphosting.yaml`. The server has its own identity on Google, so there is no service account key to copy.

### 3c. Send it up
```powershell
npm run verify
npx firebase-tools deploy --only apphosting
```
It takes several minutes and ends with an address like `launchlayer--YOUR-PROJECT.asia-southeast1.hosted.app`.

### 3d. Let people sign in there
Firebase console → Authentication → Settings → Authorised domains → add the `hosted.app` address, `launchlayer.me` and `www.launchlayer.me`.

### 3e. The three timers
Open https://shell.cloud.google.com in your project and paste this, with your own secret in the first line. Three timers are free for each billing account.
```bash
SECRET='PASTE_YOUR_CRON_SECRET'; SITE=https://www.launchlayer.me; R=asia-southeast1
gcloud services enable cloudscheduler.googleapis.com
gcloud scheduler jobs create http ll-daily  --location=$R --schedule="0 9 * * *"  --time-zone=Asia/Kolkata --uri=$SITE/api/cron/publish --http-method=GET --headers="Authorization=Bearer $SECRET" --attempt-deadline=120s
gcloud scheduler jobs create http ll-digest --location=$R --schedule="0 10 * * *" --time-zone=Asia/Kolkata --uri=$SITE/api/cron/digest  --http-method=GET --headers="Authorization=Bearer $SECRET" --attempt-deadline=120s
gcloud scheduler jobs create http ll-awake  --location=$R --schedule="*/10 * * * *" --uri=$SITE/api/health --http-method=GET
```
Then Cloud Scheduler → `ll-daily` → Force run, once. If you try it before the domain is moved, use the `hosted.app` address for `SITE` and change it later.

## 4. Connect launchlayer.me without downtime
1. Firebase console → App Hosting → your backend → Settings → **Add custom domain** → `www.launchlayer.me` → the **Migrate a domain** tab.
2. It shows records to add where you bought the domain. Add exactly those, then press Verify. Your site still runs on Vercel.
3. It then shows the records that move visitors. Add them and **remove the old A or CNAME records that point to Vercel**, or the certificate fails.
4. Add `launchlayer.me` the same way, and tick the box to redirect it to `www.launchlayer.me`.
5. Wait. A certificate usually takes a few hours, and up to a day. A warning in the browser during that time is normal. Never delete the `_acme-challenge` record: it renews the certificate.
6. Check everything from outside:
```powershell
npm run host:check -- https://www.launchlayer.me
```
7. If you use payments, change the webhook addresses at Razorpay and PayPal only if your domain changed.
8. When it has run well for a week, delete the project on Vercel, or at least its cron jobs, so nothing runs twice.

**Staying on Vercel instead?** Nothing here stops you: `vercel.json` still works. Read their current terms first, because their free plan is for non-commercial use and this site takes payments and ads.

### All the settings
| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SITE_URL=https://www.launchlayer.me` | Correct canonicals. **Your live site currently says `launchlayer.example.com`** |
| `NEXT_PUBLIC_FIREBASE_*` | Accounts and the demand board (as before) |
| `FIREBASE_SERVICE_ACCOUNT` | Only outside Firebase App Hosting: Studio, articles, Ask, maker claims |
| `CRON_SECRET` | Scheduled publishing |
| `INDEXNOW_KEY` | Notifying Bing and others |
| `GSC_SITE_URL`, `BING_WEBMASTER_API_KEY` | Search data |
| `ANTHROPIC_API_KEY` or another provider | AI briefs and drafts |
| `RAZORPAY_*`, `PAYPAL_*`, `BILLING_*` | Payments. See [PAYMENTS.md](PAYMENTS.md) |
| `RESEND_API_KEY`, `DIGEST_FROM`, `DIGEST_SECRET`, `DIGEST_POSTAL_ADDRESS` | Weekly digest. Nothing is sent until all four are set |
| `OPENAI_APPS_CHALLENGE` | ChatGPT app directory |
| `WEB_RISK_API_KEY` | Checking posted links against Google's threat list |
| `NEXT_PUBLIC_ADSENSE_CLIENT`, `_SLOT_TOOL`, `_SLOT_TASK`, `_SLOT_ARTICLE` | Ads |

`NEXT_PUBLIC_*` values are fixed at build time, so redeploy after changing them.

## 5. Database
**New database rules in v0.18, v0.19 and v0.20. Deploy them after the site is live, not before:** the old site writes votes and posts from the browser, and the new rules refuse that.
```powershell
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
```
Then vote, save a tool and post a comment on the live site. If something is refused, put the old rules back in one step: Firebase console → Firestore → Rules → History. The site works with the old rules too, but then votes can still be faked.

These rules could not be run in Google's emulator here. Test them on a separate Firebase project first if you have one.

No index changes are needed: new collections are server-only and blocked by default. Existing staff roles work. The five newer roles (manager, finance, community, support, developer) work in Operations, not on the older Admin page, because `firestore.rules` does not know them.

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
Firebase console → App Hosting → Rollouts → the last good one → Roll back. New collections are additive, so the old version ignores them.

## Continuous checks
`.github/workflows/ci.yml` runs an audit of packages, lint, types, tests, the build and the SEO audit on each push. In GitHub → Settings → Branches, make **check** required. The host does the deploying.

## Watching it
`/api/health` says `ok` when the database works and answers 503 when it fails. `degraded` means the server has no access to the database. Point an uptime monitor at it. Server errors are in Operations → Developer and in Firebase console → App Hosting → Logs.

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
