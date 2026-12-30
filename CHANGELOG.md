# Changelog

## 0.20.0 (30 December 2026)

### Added
- **Firebase App Hosting:** `apphosting.yaml`, a deployment guide with your domain, three free timers, and `npm run host:check`, which tests a live site from outside. The server uses Google's own identity, so no key file is needed.
- **This week's five:** swipeable cards of gaps counted from our own listings. No invented requests.
- “I need this” without an account. It waits on the device and is counted after joining.
- Lamps, one per confirmed person. At ten, every verified builder is told.
- Personal links that show how many people came through them, with WhatsApp, copy and a picture of the real count.
- Messages when someone joins through your link, offers a solution, or a new listing closes the gap.
- Operations: “Does sharing bring people?”

### Changed
- The person who posts a request counts as its first vote.
- Requests can be written before joining, like the listing form.
- The board, request pages and Pulse read one shared copy instead of reading the database in every visitor's browser. A popular link costs a few reads a minute.
- Request pages are in the HTML, so search engines and link previews see them.

### Fixed
- **Who voted on what was readable by anyone.** The new database rules close it.
- Deleting an account now removes its votes and follows too.
- README advised a key restriction that would have made public listings disappear.
- Wording and checks that assumed Vercel.

### You must do
Deploy the site first, then the rules: `npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID`.

## 0.19.0 (30 December 2026)

### Added
- **A film for makers**, “You built it. One visitor. It was you.” 53 seconds, 16:9 and 9:16. On the home page people choose “I made something” or “I need a tool”. When a film ends, it offers one next step.
- `/watch/makers`, with captions, the full words and video data for search engines.
- “What jobs does it do?” on the submit form, and “It uses AI”, so a website or app without AI can be listed honestly.
- What you sent, and where it stands, on Manage your listing. One tap to claim it once it is live.
- Three help answers for makers.

### Fixed
- **Products people sent in were never linked to a job**, so they did not appear in any guide.
- **Approving a product could replace another listing with the same name.** Now it gets its own address, and the same website cannot be listed twice.
- **Makers were never told the result.** Now they get a notification, with a reason when it is sent back.
- **The submit form was hidden until people signed in.** Now they fill it in first and join last. What they typed is kept.
- Two different apps in the same app store counted as one product, so the second was hidden.
- A sign-in pass that had expired is renewed once, instead of showing an error.

### You must do
Deploy the database rules **after** the site is live: `npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID`.

## 0.18.0 (30 December 2026)

### Fixed: found by going through everything
- **Votes, saves and counts could be faked** by any signed-in account. One person is now one vote.
- **Anyone could write to the `events` collection without signing in**, at your cost. Closed.
- **Searching for “constructor” crashed the page.** So did a few other words.
- **Search put the right job first only 64% of the time** on 153 real ways of asking. Now 99%. On 40 it was never prepared for: 80% first, 90% in the first three.
- **The daily payment check could skip the oldest orders for ever** once more than 60 were waiting. The longest-waiting now go first.
- **A failed article stopped the payment check.** Each daily job now stands alone.
- **Every API or assistant article search read all articles from the database.** Now one read a minute, shared.
- **An outage** could hang pages for up to a minute, remove member listings from the site, or tell people their session had expired. Now pages use the last good copy and everything else answers at once.
- **People who had just confirmed their email** could be refused for up to an hour.
- **You could not take down your own request.** Now you can. Deleting an account removes your name from requests.
- Digest: the end of a long list would never have received an email.
- About page and policy described memberships and sponsored spaces as future plans. Your X address was the old one.

### Added
- The day-after question: did it do the job? Results by job on listings and guides.
- Daily check of official sites, dated history, and `/changes`.
- Result badges for makers, and one new assistant tool.
- Daily limits per account, an emergency stop for all public writing, and a “Needs a look” box in Operations.
- Monthly AI budget, a price per model size, and no second charge for the same request within ten minutes.
- 15 more help answers.
- Tests for cheating, floods, races, outages, search quality and cost per person.

### You must do
Deploy the new database rules **after** the site: `npx firebase-tools deploy --only firestore:rules`.

## 0.17.0 (30 December 2026)

### Added
- **Launch film** on the home page and at `/watch`, with captions and the full words. No video data loads until someone presses play.
- Video details for search engines in the page and the sitemap.
- Two events: film played, film finished.

See `docs/LAUNCH_FILM.md`.

## 0.16.0 (30 December 2026), built on your `main` at 45eecc3

### Repaired
- `main` had 17 type errors and did not build. Stacks, Circles, the weekly digest, stack reports and the ChatGPT packaging work again, now through the server.
- `pnpm-lock.yaml` and `public/llms.txt` had come back. Both break the deploy.
- Stack titles were written into structured data unescaped, the same hole fixed in 0.14.
- 5 package warnings that appeared this week. `npm audit`: 0.

### Added
- **Lumi redrawn:** 20 animated moods, a sound for each, and one drawing used for every icon: web, iPhone, iPad, Android (with themed icons), Windows, stores.
- **Splash** for the installed app, with sound where the phone allows it.
- **One-tap answers** and a **20-second tour** on the home page.
- **Stack check-up**, shared stacks with a picture, and an open file format.
- **Plus:** one payment for a year. Renewal calendar, 50 tools, sync, spreadsheet, no ads.
- **Lumi's town:** a small 3D world with a character you can dress.
- **Saving without an account.** Saved tools move to the account at sign-up.
- **“Did it do the job for you?”** on every tool, also in the API.
- Two new MCP tools: `check_ai_stack`, `search_community_stacks`.
- Offline reading of pages already opened.

### Changed
- Sign-up comes first, with Google at the top. A failed verification email no longer looks like a failed sign-up.
- Pricing answers the six common doubts, and puts people before makers.
- Header: Check-up and Real uses replace Articles and For builders, which are in the footer.

## 0.15.0 (29 December 2026)

### Added
- **Payments:** Razorpay for India and PayPal elsewhere. Subscriptions, one-off payments, plan changes, cancellation, full and partial refunds, receipts, signed webhooks with replay protection, and a daily check against the providers. Off until keys are set.
- **Pricing, Billing, Maker Pro and sponsored placements.**
- **Operations dashboard** (`/ops`): business figures, people, listings, payments, costs, sponsors, support, safety, team, developer checks and activity log. Ten roles.
- **Home:** three daily picks from interests kept on the device.
- **Help centre and support requests** with ratings.
- **Link safety:** a warning page for member links, reports and appeals.
- **Contribution figure** on the account page, with every point explained.
- `/api/health`, GitHub Actions checks, backup and restore, plan setup, SEO audit and load-test scripts.

### Fixed
- Deleting an account could erase the person's data and then fail, leaving an empty account. It now checks first, and cancels paid plans.
- The microphone in Lumi was blocked by our own `Permissions-Policy` header.
- `/demand` had no heading or text in its HTML. `/pulse` and `/opportunities` had almost none.
- Share images were missing on 144 pages.
- Search titles over 65 characters on 63 pages.

### Faster
- The Firebase SDK loads only when needed. JavaScript for the first view of the home page: 355 kB → 155 kB compressed.
- `/demand` main content in a slow-phone test: 5.7 s → 0.8 s.

### Changed
- `npm run backup` now saves a file on your computer. The old command needed a storage bucket.
- Admin → Team moved to Operations → Team.
- Privacy, terms and refund pages describe payments and support.

## 0.14.0 (29 December 2026), built on 0.6.1

### Fixed
- **Security:** Next.js 16.3.8 → 16.5.3 (critical advisories, including unauthenticated remote code execution). zod 3 → 4.6.7. `npm audit`: 11 known vulnerabilities → 0.
- **Security:** stored cross-site scripting. Demand titles and listing names were written unescaped into `<script type="application/ld+json">`, so `</script><script>…` in a title ran for every visitor.
- **Search:** a missing or placeholder `NEXT_PUBLIC_SITE_URL` can no longer reach canonicals, robots.txt or the sitemap.
- **Search:** `/demand`, `/opportunities` and `/pulse` declared the home page as their canonical and shared its title.
- **Search:** sitemap `lastmod` was the build time on every page. It is now sent only when a real date is known.
- `/llms.txt` returned HTTP 500, because `public/llms.txt` clashed with the route.
- Removed the stale `pnpm-lock.yaml`. Vercel checks for it before `package-lock.json`.
- Removed the www → apex redirect from code. It loops if Vercel redirects the other way.
- Admin overview showed a loading state forever when its data failed to load.
- The browser check for Firebase settings could never pass.

### Added
- Content intelligence, editorial studio, public articles, Ask page, maker claims, search health, crawler policy, IndexNow, scheduled publishing, audit log, AI adapters with hard budgets, article API and MCP tools.
- ESLint, 99 unit and service tests, 3 live-database tests, and `npm run verify`.

### Not included
Versions 0.7–0.13 were never pushed to GitHub, so their features are not in this build. See docs/DEPLOYMENT.md → "If you have a newer local copy".
