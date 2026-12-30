# AI strategy: where AI helps, and where it must not decide

A working plan, not a forecast. Anything marked *guess* has no data behind it yet.

## The position
Most directories list tools. LaunchLayer has something harder to copy: a record of **what people need and cannot find**. AI should make that record better and easier to use. It should not write pages at scale.

## Rules
1. **Rules first, AI second.** Search, ranking, matching, link checks and scoring are ordinary code: free, instant, and explainable.
2. **AI drafts, a person decides.** AI cannot publish, suspend, refund, rank or reply to a customer.
3. **Every AI use has a budget and an off switch.** Daily limits are reserved before each call.
4. **Say so.** Articles state which parts AI helped with.
5. **No personal data in prompts** unless the person asked for that exact help.

## What runs today
| Use | AI? | Cost per use |
|---|---|---|
| Search, daily picks, Lumi, Telegram, MCP | No, our own rules | None |
| Grouping questions into topics, scoring them | No | None |
| Link warnings | No, plus Google's threat list if you connect it | None at low volume |
| Article outlines and drafts | Yes, optional | Shown in Studio once prices are entered |

## Next, in order
Each step starts only when the one before has met its test.

**1. Better search by meaning.** Today, search matches words and synonyms. Compute an embedding once for each listing and guide, and compare locally.
*Start when:* over 10% of searches find nothing for a month. *Keep if:* that share falls by a third. *Risk:* low. Nothing personal is sent if only listings are embedded, but a search phrase must also be embedded, so use a small self-hosted model or tell people.

**2. Ticket drafts for staff.** Suggest a reply from the help centre, for a person to edit and send.
*Start when:* more than 20 tickets a week. *Keep if:* the typical first reply is twice as fast and ratings do not fall. *Risk:* medium. Tickets hold personal data, so update the privacy policy and remove payment references first.

**3. Freshness checks.** Compare a tool's own pricing page with our listing and flag differences to an editor.
*Start when:* the catalogue passes 200 tools. *Keep if:* editors accept over 70% of flags. *Risk:* low. Use the existing safe fetcher and respect each site's robots.txt.

**4. Requirement helper on the demand board.** Turn a vague request into a clear one, shown as a suggestion the person can reject.
*Keep if:* helped requests get more votes and replies than others. *Risk:* medium. People may post what the AI guessed.

**5. A paid "should I build this?" report for makers.** Based on real searches, questions and votes, with counts and dates.
*Start when:* there are at least 500 real requests or questions. *Risk:* high if sold early: thin data sold as insight would cost the trust this depends on.

## Not doing
- Auto-published articles, AI reviews, or AI people. They break trust, and search and ad rules.
- Automatic moderation penalties. AI may sort a queue, never punish.
- A general chatbot. Others do it better, and each question would cost money.
- Training a model on members' posts.

## What makes this hard to copy
| Asset | Today | Grows when |
|---|---|---|
| Unmet-need data | Small | People search, ask and vote |
| Verified makers | Built, no users yet | Makers claim listings |
| Reviews that say what the tool was used for | Built | Saved tools prompt an honest review |
| Read access for AI assistants (MCP, API) | Live once deployed | Assistants cite us |

The honest summary: the code is not the advantage. The data is, and it starts near zero.

## Costs
AI cost follows work done by staff, not visitors. Free search, picks and Lumi make no paid AI calls. If a visitor-facing AI feature is ever added, put it behind sign-in, with a limit per person and a daily limit for the whole site.

## Watch
Searches with no result, visits sent to makers, share of AI drafts that editors publish, cost per published article, and tickets solved in one reply. Not number of AI calls.
