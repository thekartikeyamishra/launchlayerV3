# Feature decisions

| Feature | Decision | Why |
|---|---|---|
| Security upgrades, XSS fix, canonical fix | REQUIRED, done | Live risk, and it blocks search |
| Question inbox, grouping, scoring, risk flags | IMPLEMENT NOW, done | Core differentiator, no running cost |
| Editorial workflow with human approval | IMPLEMENT NOW, done | Google's spam policy targets mass-produced pages that add no value |
| Search health, crawler policy, IndexNow | IMPLEMENT NOW, done | Would have caught the canonical bug |
| Maker claims | IMPLEMENT NOW, done | Fresher listings, and a reason for makers to return |
| Article API and MCP tools | IMPLEMENT NOW, done | Read-only and cheap |
| AI briefs and drafts | PILOT, built | Off until you add a key. Judge on 10 real articles |
| Search Console and Bing connectors | PILOT, built | Tested against documented formats, not live accounts |
| PostgreSQL migration | REJECT for now | Cost and risk with no measured need |
| Community posts, votes, reputation | DEFER | The demand board and reviews already do this. Wait for activity |
| Maker Pro and sponsored placements | IMPLEMENT NOW, done | You asked for payments. Neither changes ranking. Off until keys are set |
| Plus: one payment a year, no renewal | IMPLEMENT NOW, done | Small fees, nothing to forget, works with UPI |
| Lumi's 20 moods, sounds, splash, 3D town | IMPLEMENT NOW, done | Asked for. No media files, and 3D loads only on its own page |
| Countdown timers, “3 people are looking”, made-up scarcity | REJECT | You asked for fear of missing out. Invented pressure is a listed dark pattern in India's 2023 guidelines and breaks store rules. Real numbers are shown instead |
| Cash or credit for invites | DEFER | Attracts fake accounts. Sharing a stack already gives the other person something useful |
| Ask the next day whether a tool worked | IMPLEMENT NOW, done | The one thing neither a list nor an AI has. See MOATS.md |
| Daily check and dated change log | IMPLEMENT NOW, done | Cannot be made afterwards |
| A paid AI model answering visitors | REJECT for now | Rules answer 99% of prepared and 80% of unseen wording at no cost. Revisit if people report bad answers |
| Reading competitors' or makers' prices automatically | DEFER | Breaks some sites' terms and goes wrong often |
| Paying to be listed or to rank | REJECT | Breaks the promise the site is built on |
| Daily picks from chosen interests | IMPLEMENT NOW, done | A useful result in a few seconds, with no account |
| Streaks, countdowns, guilt messages | REJECT | They create pressure, not value |
| Contribution figure with reasons and appeal | IMPLEMENT NOW, done | Private, capped, and never lowered by time away |
| Public trust score for people | REJECT for now | Easy to game while votes can be inflated, and harmful when wrong |
| Support requests | IMPLEMENT NOW, done | Needed before taking money |
| Ticket emails | DEFER | Needs an email provider and a verified sending domain |
| Link warnings and appeals | IMPLEMENT NOW, done | The demand board lets members post links |
| Ten staff roles | IMPLEMENT NOW, done | Asked for. Most teams of one need only the first |
| Lifetime value, forecasts | DEFER | No customers yet, so any number would be invented |
| Community chat, groups, messaging, courses | DEFER | Empty rooms look worse than none. Revisit at 500 weekly active members |
| Marketplace checkout, escrow | DEFER | Same, plus seller risk |
| Agent write access | DEFER | No demand yet. Agents can read everything public |
| Google Trends connector | NEEDS EVIDENCE | Official API access is restricted |
| Reddit connector | NEEDS EVIDENCE | Commercial use needs Reddit's approval |
| Dark theme | DEFER | Existing screens use fixed white surfaces. Needs a full token pass |
| Hindi interface | DEFER | Search and question analysis already read Hindi and Hinglish |
| Auto-publishing, fake reviews, auto-backlinks, auto-posting | REJECT | Breaks trust and platform rules |
