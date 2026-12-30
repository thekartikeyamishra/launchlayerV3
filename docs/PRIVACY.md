# Personal data map
For your legal reviewer. This is not legal advice.

| Data | Where | Why | Kept | Deleted by |
|---|---|---|---|---|
| Account (email, name) | Firebase Auth, `users` | Sign-in | Until deletion | Account page |
| Reviews, saves, notes | Firestore | The product | Until deletion | Account page |
| Demand posts, comments | Firestore | Public board | Until removed | On request |
| Product claims | `listingClaims` | Prove ownership | Until withdrawn | Withdraw, or account deletion |
| Search phrases (totals only) | `searchTerms` | Decide what to cover | 180 days after last use | Automatic at each sync |
| Asked questions (text only) | `contentQuestions` | Decide what to cover | No fixed limit yet | Studio, on request |
| Orders, payments, receipts | `billingOrders`, `billingPayments` | Selling, refunds, tax | As tax law requires | Not self-serve. Kept after account deletion |
| Support requests | `tickets` | Answering | Until account deletion | Account deletion |
| Days used, counts | `userActivity` | Whether people return | Until account deletion | Account deletion |
| Listing totals | `listingStats` | Figures for makers | No fixed limit yet | Holds no personal data |
| AI stack with prices (Plus only) | `aiStacks` | Sync and reminders | Until account deletion | Account deletion |
| Circle, digest settings | `circleMembers`, `digestSubscribers` | Local meetups, weekly email | Until account deletion | Account deletion, or unsubscribe |
| “Did it work?” answers | `outcomes` | Totals on tool pages | Until account deletion | Account deletion |
| Stacks | `stacks` | Public workflows | Published ones stay without a name | Account deletion |
| Today's contribution count | `userQuota` | Stop spam | Replaced daily | Account deletion |
| Tools opened, waiting answers | Device only | Ask once whether it worked | 30 days | Clear site data, or “Don’t ask” |
| Interests | The person's own browser | Daily picks | Until cleared | The person |
| Staff actions | `auditLogs` | Accountability | No fixed limit yet | Manual |

**Processors:** Google (Firebase, Analytics, AdSense, Web Risk), Razorpay, PayPal, Resend, Vercel, and any AI provider you connect. Bing receives public URLs only.

**Before launch, ask a qualified reviewer about:** DPDP Act notice and consent wording and the current commencement dates, retention for the three open items above, processor contracts, and age rules.
