# Changelog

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
