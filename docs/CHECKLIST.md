# Production checklist

Do these in order. Stop at the first one that fails.

## Before merging
- [ ] The patch is on a branch made from `main` at `45eecc3`. See docs/DEPLOYMENT.md, step 1
- [ ] `pnpm-lock.yaml` and `public/llms.txt` are gone
- [ ] `npm ci` then `npm run verify` finishes without errors
- [ ] `npm run backup` made a file, and you moved it somewhere encrypted

## Settings in Vercel
- [ ] `NEXT_PUBLIC_SITE_URL=https://www.launchlayer.me`
- [ ] All `NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_SERVICE_ACCOUNT` and `CRON_SECRET`
- [ ] A paid Vercel plan, if you show ads or sell anything
- [ ] Budget alert in Google Cloud Billing

## Accounts
- [ ] Create the super admin (docs/DEPLOYMENT.md, step 6). The password is typed at a hidden prompt
- [ ] Turn on multi-factor sign-in in Firebase, and use Google accounts with 2-step verification for staff

## After deploying to a preview
- [ ] `/api/health` says `ok`
- [ ] `/robots.txt` and `/sitemap.xml` show `www.launchlayer.me`, never `example.com`
- [ ] Sign up, verify the email, save a tool, write a review, delete the test account
- [ ] Operations opens for you, and not for an ordinary account
- [ ] Operations → Developer → **Run checks**: everything Fine
- [ ] Do the check-up, share it, and open the link on another phone
- [ ] Install the site on an Android phone and an iPhone: icon, splash, sound button
- [ ] Deploy the database rules, then vote, save, comment and review once each
- [ ] Open a tool, come back the next day, and answer the question
- [ ] The morning after: Operations has no “Needs a look” box
- [ ] Play the film on the home page, with sound, on both phones
- [ ] Walk around Lumi's town on a cheap phone
- [ ] Publish one stack: send, approve in Operations → Stacks, see it on `/stacks`
- [ ] Send a support request, reply from Operations, see the reply

## Payments (leave the keys empty to launch without them)
- [ ] Every row of docs/PAYMENTS.md, step 4, in test mode
- [ ] An accountant has checked GST and receipts. A lawyer has checked the terms, privacy and refund pages
- [ ] Live keys, one real purchase, one real refund

## Going live
- [ ] Promote. Repeat the `/api/health`, robots and sitemap checks on the live address
- [ ] `npm run seo:audit -- https://www.launchlayer.me` shows no errors
- [ ] Submit the sitemap in Search Console and Bing
- [ ] Point a free uptime monitor at `/api/health`

## First week
- [ ] Daily: Operations → Developer (errors, failed messages) and Support
- [ ] Review the 90 listings. They were last checked in October 2026
- [ ] Publish 5 to 10 real, sourced articles before applying to AdSense
- [ ] Practise a restore into a separate test project
