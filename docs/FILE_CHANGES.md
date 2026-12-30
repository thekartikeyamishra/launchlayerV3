# File changes: v0.14.0 to v0.15.0

74 created, 61 changed, 1 removed. For v0.6.1 (what GitHub has) to v0.14.0, see CHANGELOG.md. When updating from GitHub, also remove `pnpm-lock.yaml` and `public/llms.txt`.

## Created

| File | Why |
|---|---|
| `.github/workflows/ci.yml` | Checks on every push |
| `docs/AI_STRATEGY.md` | AI plan |
| `docs/CHECKLIST.md` | Launch steps in order |
| `docs/FILE_CHANGES.md` | This list |
| `docs/PAYMENTS.md` | Setup, test run, problems |
| `docs/PLAY_STORE.md` | Android steps |
| `docs/PRODUCTION_READINESS.md` | What is ready and what is not |
| `docs/SEO_AUDIT.md` | Every public page, made by the audit script |
| `docs/TESTING.md` | Tests and results |
| `scripts/backup.mjs` | Copy the whole Firestore database to a file on your computer, and restore it |
| `scripts/load-test.mjs` | How the built site copes with many visitors at once |
| `scripts/seo-audit.mjs` | Check every public page the way a crawler sees it, and write docs/SEO_AUDIT.md |
| `scripts/setup-billing.mjs` | Create the Maker Pro plans at Razorpay and PayPal from the prices in our code, and print the settings to paste |
| `src/app/api/billing/route.ts` | A signed-in person's own billing: plan, orders, receipts, checkout, cancel, placements |
| `src/app/api/health/route.ts` | For uptime monitors: 200 when the site and its database answer, 503 when not |
| `src/app/api/links/route.ts` | Report an unsafe link, or a warning that is wrong |
| `src/app/api/me/route.ts` | The signed-in person's contribution record, the once-a-day visit count, and the removal of server-side personal records when an account is deleted |
| `src/app/api/ops/[area]/route.ts` | Every operations action, each with its own server-checked permission |
| `src/app/api/support/route.ts` | A signed-in person's own support requests |
| `src/app/api/t/route.ts` | Counts listing views and visits to official sites |
| `src/app/api/webhooks/[provider]/route.ts` | Payment notifications |
| `src/app/billing/page.tsx` | Billing page |
| `src/app/billing/simulate/page.tsx` | Pretend payment page for local testing |
| `src/app/error.tsx` | Friendly error page |
| `src/app/global-error.tsx` | Shown only if the site frame itself fails, so it cannot rely on our styles |
| `src/app/help/page.tsx` | Help centre page |
| `src/app/leaving/page.tsx` | A pause before links that other people posted |
| `src/app/ops/page.tsx` | Operations dashboard (staff) |
| `src/app/pricing/page.tsx` | What is free, what is paid, and what money does not buy |
| `src/app/support/page.tsx` | Support page |
| `src/components/BillingPanel.tsx` | Plan, checkout, cancellation and receipts |
| `src/components/ContributionCard.tsx` | What you have added, and exactly how the number is made |
| `src/components/DailyVisit.tsx` | Once a day for signed-in people: count the visit and learn whether a paid plan is active |
| `src/components/DemandBoard.tsx` | The interactive part of the demand page |
| `src/components/ForYou.tsx` | Choose what you use AI for, see three picks that change daily |
| `src/components/HelpSearch.tsx` | Searchable help |
| `src/components/PriceTable.tsx` | Plan comparison with a billing-country choice |
| `src/components/ReportLink.tsx` | Say that a link is unsafe, or that our warning is wrong |
| `src/components/SimulatePanel.tsx` | Pretend payment buttons, local only |
| `src/components/SponsorLink.tsx` | Counted sponsored link |
| `src/components/Sponsored.tsx` | Paid placements, labelled |
| `src/components/SupportPanel.tsx` | Open a request, see replies, answer, rate |
| `src/components/ViewCount.tsx` | Counts a listing view |
| `src/components/ops/Developer.tsx` | Is everything connected and working? Shows whether a setting exists, never its value |
| `src/components/ops/Listings.tsx` | Find, add, edit, hide and restore listings |
| `src/components/ops/Money.tsx` | Subscriptions, payments and refunds |
| `src/components/ops/Ops.tsx` | Operations shell |
| `src/components/ops/Overview.tsx` | How the business is doing |
| `src/components/ops/People.tsx` | Find people, suspend and restore |
| `src/components/ops/Small.tsx` | Costs, sponsors, safety queue, team and activity log |
| `src/components/ops/Tickets.tsx` | Answer support requests |
| `src/components/ops/charts.tsx` | One-series line chart with hover, keyboard reading and a table view |
| `src/lib/beacon.ts` | Tell our own server that a listing was viewed or its site opened |
| `src/lib/billing/logic.ts` | Billing rules as pure functions: who has access, what can be refunded, what we earn |
| `src/lib/billing/plans.ts` | The price book |
| `src/lib/contributions.ts` | A plain record of what someone has contributed, with every point explained |
| `src/lib/db-core.ts` | The data functions, moved from db.ts |
| `src/lib/demand-search.ts` | Small pure helpers shared by the demand board, kept free of the Firebase SDK |
| `src/lib/firebase-config.ts` | Public Firebase settings, without loading the SDK |
| `src/lib/help-data.ts` | Help centre answers |
| `src/lib/interests.ts` | What someone chose to see first |
| `src/lib/pro-flag.ts` | Remembers on this device that a paid plan is active, so ads can be left out without waiting for the server |
| `src/lib/safety/links.ts` | Explains why a link deserves a second look |
| `src/lib/server/activity.ts` | First-party activity counts |
| `src/lib/server/billing/providers.ts` | Razorpay and PayPal behind one interface |
| `src/lib/server/billing/service.ts` | Billing use cases |
| `src/lib/server/flags.ts` | Switches for turning a feature off quickly without a deploy |
| `src/lib/server/link-check.ts` | Pattern checks plus Google Web Risk, when a key is set |
| `src/lib/server/ops.ts` | The operations dashboard: figures, people, listings, moderation and team |
| `src/lib/server/support.ts` | Support tickets between signed-in people and staff |
| `tests/billing-setup.test.ts` | Plan setup script |
| `tests/billing.test.ts` | Payment rules, refunds, webhooks, both providers |
| `tests/e2e/platform.py` | Browser test of the new journeys |
| `tests/platform.test.ts` | Roles, activity, links, support, operations |

## Changed

| File | Why |
|---|---|
| `.env.example` | New settings for payments, link checks and the article ad slot |
| `.gitignore` | Keep database copies out of Git |
| `AGENTS.md` | Rules for payments and late loading |
| `CHANGELOG.md` | This release |
| `README.md` | This release, ten roles, your admin email |
| `docs/ARCHITECTURE.md` | Updated for this release |
| `docs/DECISIONS.md` | Updated for this release |
| `docs/DEPLOYMENT.md` | Updated for this release |
| `docs/KNOWN_LIMITATIONS.md` | Updated for this release |
| `docs/PRIVACY.md` | Updated for this release |
| `docs/SECURITY.md` | Updated for this release |
| `docs/UNIT_ECONOMICS.md` | Updated for this release |
| `next.config.ts` | Allow the microphone on our own pages, which Lumi needs |
| `package-lock.json` | Version |
| `package.json` | Version and new commands |
| `scripts/create-admin.mjs` | Ten roles, and settings from a secret manager |
| `src/app/account/page.tsx` | Contribution figure, links, safer deletion, fuller export |
| `src/app/admin/page.tsx` | Team moved to Operations |
| `src/app/api/claims/route.ts` | Figures and matching questions for makers |
| `src/app/api/cron/publish/route.ts` | Daily payment check |
| `src/app/api/questions/route.ts` | On/off switch |
| `src/app/api/studio/claims/route.ts` | Refresh listings after approval |
| `src/app/articles/[slug]/page.tsx` | Ad space, share image |
| `src/app/categories/[slug]/page.tsx` | Share image |
| `src/app/compare/[pair]/page.tsx` | Share image, title length |
| `src/app/contact/page.tsx` | Links to help and support |
| `src/app/demand/[id]/DetailClient.tsx` | Posted links open through the safety page |
| `src/app/demand/[id]/page.tsx` | Share image |
| `src/app/demand/page.tsx` | Heading and explanation in the HTML |
| `src/app/layout.tsx` | Once-a-day visit count |
| `src/app/legal/privacy/page.tsx` | Payments, support, link checks |
| `src/app/legal/refund/page.tsx` | Where to cancel and ask |
| `src/app/legal/terms/page.tsx` | Renewals and price changes |
| `src/app/opportunities/layout.tsx` | Explanation in the HTML |
| `src/app/page.tsx` | Daily picks, sponsored space |
| `src/app/pulse/layout.tsx` | Explanation in the HTML |
| `src/app/robots.ts` | Keep private pages out |
| `src/app/sitemap.ts` | Pricing and help |
| `src/app/tasks/[slug]/page.tsx` | Share image, title length |
| `src/app/tools/[slug]/page.tsx` | View count, saves from the server, share image, title length |
| `src/components/AdSlot.tsx` | No ads for Maker Pro |
| `src/components/Footer.tsx` | Pricing and help links |
| `src/components/Header.tsx` | Operations link, late sign-in code |
| `src/components/HomeDemand.tsx` | Reads our cached API instead of the database |
| `src/components/MakerPanel.tsx` | Figures, download, placement request |
| `src/components/ToolActions.tsx` | Visit count, no database call to show saves |
| `src/components/ToolReviews.tsx` | Loads when the reader gets near |
| `src/components/studio/client.tsx` | Wording |
| `src/context/AuthContext.tsx` | Loads the sign-in SDK after the page |
| `src/lib/analytics.ts` | Loads the SDK only when needed, new event names |
| `src/lib/db.ts` | Thin front that loads the data code on first use |
| `src/lib/directory-types.ts` | Hidden and staff-edited listings |
| `src/lib/directory.ts` | More than one page of listings, hidden listings, refresh tag |
| `src/lib/firebase.ts` | Settings moved to their own file |
| `src/lib/roles.ts` | Ten roles and permissions |
| `src/lib/server/api.ts` | Recent sign-in check, error list |
| `src/lib/server/content-service.ts` | Matches the new staff type |
| `src/lib/server/store.ts` | Counting, and IDs for older records |
| `src/lib/site.ts` | Share image and title helpers |
| `tests/firestore-live.test.ts` | New checks on a live store |
| `tests/services.test.ts` | Matches the new staff type |

## Removed

| File | Why |
|---|---|
| `src/components/AdminTeam.tsx` | Replaced by Operations → Team |
