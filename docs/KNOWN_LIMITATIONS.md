# Known limits

**Not tested against live services** (this environment could not reach them): Firebase sign-in, **Razorpay, PayPal**, Google Web Risk, Search Console, Bing, IndexNow and AI providers. Requests follow the published formats and are unit-tested. Check each once after deploying.

**Database:** tested with the real Firestore client against an open-source emulator, not Google's. `firestore.rules` is unchanged and has not been run through Google's emulator.

- Scheduled articles publish once a day, because of the free cron limit.
- The duplicate check covers your own articles only.
- Topic grouping compares words, not meaning, so synonyms may need a manual merge.
- Lists stop at 1,000 records.
- Search Console data covers the top 500 queries and pages.
- The 90 listed tools were last reviewed in October 2026 and pass your own 90-day freshness limit in January.
- Dark theme and Hindi interface are not built. See DECISIONS.md.
- **Support has no email yet.** People see replies on the Support page. Staff must check Operations.
- **Staff multi-factor sign-in has no screen here.** Use Google accounts with 2-step verification until it does.
- **Votes can be inflated** (see SECURITY.md). They feed the contribution figure (25 points at most), but not the price of anything.
- Operations totals read the latest 1,000 orders and payments, and says so when that is reached.
- "Active people" counts signed-in people from this release onward. Earlier days are blank.
- Listing views are counted once per visitor a day on each server, so a busy site will count slightly high.
- Sponsored placements appear and disappear within an hour of their time.
- Receipts are payment receipts, not GST tax invoices.
- Chat, groups, messages between members, courses and rewards from the brief are not built. This is a tools directory, and it has no crowd to fill them yet.
- The Android app's code is not in this repository.
- 100,000 monthly visitors is a target. No code can guarantee rankings, AI citations or AdSense approval.
