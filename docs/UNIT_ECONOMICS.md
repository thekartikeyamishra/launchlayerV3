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
| Sponsored placement | ₹2,999 | ₹70.78 | ₹2,928.22 |

GST on your own sales, if you are registered, comes out of these too. At 18% included in the price, ₹499 contains ₹76.12 of tax.

**Break-even:** monthly fixed costs ÷ what one subscriber leaves. For example, fixed costs of ₹5,000 a month need 11 monthly subscribers (5,000 ÷ 487.22 = 10.3).

**Cost per user:** Operations → Costs takes the real bills. Overview then shows income, costs, contribution and cost to win a customer. Lifetime value waits for real renewals.

**New database work per person:** about 3 writes on each day a signed-in person visits, 1 to 2 for each listing view or visit (at most 5,000 a day per server), and about 6 for each payment.

**Track first:** cost per published article, share of article readers who open a tool page, and returning visitors. Not page views.
