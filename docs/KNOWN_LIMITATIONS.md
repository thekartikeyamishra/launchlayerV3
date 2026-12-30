# Known limits

**Not tested against live services** (this environment could not reach them): Firebase sign-in, **Razorpay, PayPal**, Google Web Risk, Search Console, Bing, IndexNow and AI providers. Requests follow the published formats and are unit-tested. Check each once after deploying.

**Database:** tested with the real Firestore client against an open-source emulator, not Google's. That emulator does not keep simultaneous changes apart, so votes arriving at the same moment were tested in memory, and rely on Google's documented transactions in production. **`firestore.rules` changed in v0.18 and has not been run through Google's emulator.**

- **Firebase App Hosting was not deployed from here.** Google's own build tool built the site and I ran the result, but a real backend, the domain, the timers and the server identity need your account. Google's version table did not list Next.js 16 when I read it (30 December 2026), so treat its support as a preview.
- A change is seen at once by the server that made it. Another server, or Google's network, can show a copy up to 5 minutes old, and the list of requests up to 30.
- “Missing from our list” is about our list. A tool may exist that we have not added.
- Someone with several confirmed addresses can still light several lamps.
- Scheduled articles publish once a day, because the daily timer runs once.
- The duplicate check covers your own articles only.
- Topic grouping compares words, not meaning, so synonyms may need a manual merge.
- Lists stop at 1,000 records.
- Search Console data covers the top 500 queries and pages.
- The 90 listed tools were last reviewed in October 2026 and pass your own 90-day freshness limit in January.
- **Community code was rebuilt from what survived.** The Stacks, Circles and digest pages are yours. The functions behind them had been overwritten, so I wrote new ones. If people had already joined Circles, their records may sit under a name I cannot see: compare `circleMembers` with your database. City counts are read from `circleCounts`, as before.
- Digest email has not been sent for real. Open `/api/cron/digest?dry=1` with the cron secret first: it shows what would be sent.
- Plus reminders are a calendar file. If a renewal date changes, download it again.
- The splash sound plays only where the phone allows sound before a tap. Many do not.
- The 3D town was tested with software graphics, not on real phones. It lowers its own quality when a device is slow.
- Dark theme and Hindi interface are not built. See DECISIONS.md.
- **Support has no email yet.** People see replies on the Support page. Staff must check Operations.
- **Staff multi-factor sign-in has no screen here.** Use Google accounts with 2-step verification until it does.
- Someone with several confirmed email addresses can still vote several times.
- Comments keep the writer's name after an account is deleted, unless they ask. Requests lose it.
- The daily check looks at about 12 sites a day, so each of the 90 is seen every eight days or so. It sees whether a site answers and where it leads. It does not read prices.
- Answers to “did it do the job” are what people told us, not a measurement.
- Operations totals read the latest 1,000 orders and payments, and says so when that is reached.
- "Active people" counts signed-in people from this release onward. Earlier days are blank.
- Listing views are counted once per visitor a day on each server, so a busy site will count slightly high.
- Sponsored placements appear and disappear within an hour of their time.
- Receipts are payment receipts, not GST tax invoices.
- Chat, groups, messages between members, courses, invite rewards and a public trust score from the brief are not built. This is a tools directory, and it has no crowd to fill them yet.
- The Android app's code is not in this repository.
- 100,000 monthly visitors is a target. No code can guarantee rankings, AI citations or AdSense approval.
