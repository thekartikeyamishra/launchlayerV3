# Architecture

One Next.js app (App Router) on Vercel, with Firebase Auth and Firestore. No queue, cache server or microservices: nothing measured calls for them.

```
Browser ──client SDK + firestore.rules──► Firestore: users, demandPosts, reviews, saves
        └─Bearer ID token──► /api/studio, /api/claims ──Admin SDK──► server-only collections
Visitors, crawlers ──► server-rendered pages ──► publishedArticles (approved snapshots only)
```

| Layer | Path | Rule |
|---|---|---|
| Domain | `src/lib/content/*` | Pure functions. No Firebase, no Next.js, no AI |
| Services | `src/lib/server/*-service.ts` | Take a `Store` and an `Actor`, so they run in tests without a database |
| Adapters | `store.ts`, `ai/provider.ts`, `connectors.ts`, `safe-fetch.ts` | The only code that talks to the outside |
| Routes | `src/app/api/*` | Authenticate → authorise → validate → call a service |

## Payments
```
Browser ─► /api/billing ─► order saved ─► provider ─► person pays
                                              │
Webhook, return page, daily job ─► syncOrder ─┴► asks the provider ─► saves payment, dates, access
```
`src/lib/billing` holds prices and pure rules. `src/lib/server/billing` holds the two providers and the service. A third provider is one more adapter.

## Server-only collections
`billingOrders` · `billingPayments` · `billingEvents` · `sponsorships` · `counters` · `costs` · `tickets` · `linkReports` · `userActivity` · `metricsDaily` · `cohorts` · `listingStats` · `errorLogs` (50 a day at most) · `contentQuestions` · `contentOpportunities` · `contentArticles` · `contentArticleVersions` · `publishedArticles` · `listingClaims` · `searchTerms` (180-day retention) · `searchMetrics` · `indexSubmissions` · `aiUsage` · `appSettings` · `auditLogs` · `userQuota` · `eventsDaily` · `toolWatch` · `toolOutcomes` · `outcomes` · `aiMonths` · `aiLast`

No composite indexes: queries filter on one field and sort in memory, capped at 1,000 documents. Move to paginated, indexed queries before any collection passes about 800.

When orders pass 1,000, store monthly totals from the daily job and read those in Operations.

## Public contributions
Votes, posts, comments, saves, reviews, submissions and reports go to `/api/board` → `src/lib/server/board.ts`. Each is one atomic change: daily limit, suspension check, the document and its count. Browsers only read.

## When the database is slow or gone
`guard.ts` gives each call a time limit and rests for 20 seconds after three failures. `memo.ts` shares reads and serves the last good copy. `rest-guard.ts` does the same for public pages. Extras on a page get four seconds.

## Loading the database code late
`src/lib/db.ts` is a thin front that loads `db-core.ts` and the Firebase SDK on first use. Import from `db.ts`, never from `db-core.ts` or `firebase/firestore`, in anything that appears on a public page.

## Key decisions
- **Firebase stays.** The brief suggested PostgreSQL for new projects and asked to keep suitable infrastructure. `Store` is an 8-method interface, so a Postgres adapter is one file.
- **Published articles are snapshots.** A draft can be edited while the live page stays exactly as approved.
- **Approval is tied to a content hash.** If the text changes, the approval is void.
- **Grouping, scoring and checks are deterministic.** Free, repeatable and explainable. AI only drafts.
