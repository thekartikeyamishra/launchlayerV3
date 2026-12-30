# Costs

Quantities below are estimates from the code's behaviour. Prices change, so multiply by the current price pages.

**Assumptions:** 4 page views per user per month, 95% served from cache, 0.5 searches per user, 2% of users sign in and do 10 database actions each, 20 articles a month.

| Per month | 1,000 users | 10,000 users | 100,000 users |
|---|---|---|---|
| Page views | 4,000 | 40,000 | 400,000 |
| Uncached renders | 200 | 2,000 | 20,000 |
| Search-count writes (hard cap 2,000 a day per instance) | 500 | 5,000 | 50,000 |
| Signed-in database actions | 200 | 2,000 | 20,000 |
| AI calls (20 briefs, 30 drafts) | 50 | 50 | 50 |
| AI tokens, rough estimate | 340,000 | 340,000 | 340,000 |

- AI cost follows articles, not visitors. Each article's cost appears in Studio → Settings once you enter your provider's prices.
- Vercel's Hobby plan is for non-commercial use. Budget for a paid plan before you run ads or sell anything.
- Set a budget alert in Google Cloud Billing. Studio limits do not cover Firestore.

## Income
Two sources beyond ads: Maker Pro and sponsored placements (docs/PAYMENTS.md). Nothing has been sold, so nothing is forecast.

**What each sale leaves before other costs.** Replace the fee with the one on your own statement. The example assumes 2.36% for Razorpay (2% plus 18% GST on the fee), which is a common published rate, not a quote.

| Sale | Price | Example fee | Left |
|---|---|---|---|
| Maker Pro, monthly | ₹499 | ₹11.78 | ₹487.22 |
| Maker Pro, yearly | ₹4,990 | ₹117.76 | ₹4,872.24 |
| Plus, one year | ₹299 | ₹7.06 | ₹291.94 |
| Sponsored placement | ₹2,999 | ₹70.78 | ₹2,928.22 |

GST on your own sales, if you are registered, comes out of these too. At 18% included in the price, ₹499 contains ₹76.12 of tax.

**One Plus customer in India, for a year:** ₹299 − ₹7.06 fee = ₹291.94. If you are registered for GST, ₹45.61 of the price is tax, which leaves ₹246.33. A Plus member adds a few database writes a year and no AI calls. So nearly all of it is left, before your time, refunds and fixed costs.

**One Plus customer abroad:** $12 less PayPal's fee. Small PayPal payments carry a fixed part, which is why Plus is sold by the year and not at $1 a month. Read the exact fee on your first real statement.

**Break-even:** monthly fixed costs ÷ what one subscriber leaves. For example, fixed costs of ₹5,000 a month need 11 monthly subscribers (5,000 ÷ 487.22 = 10.3).

**Cost per user:** Operations → Costs takes the real bills. Overview then shows income, costs, contribution and cost to win a customer. Lifetime value waits for real renewals.

## What one person costs
Measured by running the real code and counting (`tests/cost.test.ts`). Prices: Google's list price for the default location on 30 December 2026, $0.03 per 100,000 reads and $0.09 per 100,000 writes, ignoring the free 50,000 reads and 20,000 writes a day. Check the price for your own location.

| One month | Reads | Writes | Per 1,000 people |
|---|---|---|---|
| Visitor, 2 visits | 10 | 10 | $0.012 |
| Free member, 8 days | 90 | 70 | $0.090 |
| Plus member, 8 days | 98 | 74 | $0.096 |
| Buying Plus, once | 12 | 8 | $0.011 |

**AI cost per person: zero.** Search, Lumi and the check-up use rules, not a paid model. So 10 or 10 million questions cost the same. AI is used only by your editors for articles, under daily and monthly limits. If a paid model ever answers visitors, give it a limit per person first.

**One Plus member for a year:** ₹299 − ₹7.06 example payment fee − about ₹0.11 database (at an example ₹90 to the dollar) = **₹291.83, or 97.6%**, before GST, hosting, refunds and your time. If you are GST registered, ₹45.61 of the ₹299 is tax: ₹246.22 is left.

**So your costs are fixed costs.** With hosting at an example ₹1,800 a month, 7 Plus sales a month cover it (1,800 ÷ 291.83 = 6.2). What decides profit is how many people pay, not what they cost. The cost test fails if a change makes people more expensive.

**The one cost that can grow: film traffic.** See docs/LAUNCH_FILM.md.

**Track first:** cost per published article, share of article readers who open a tool page, and returning visitors. Not page views.
