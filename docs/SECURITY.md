# Security

| Threat | Control | Evidence |
|---|---|---|
| Stored XSS in structured data | `jsonLd()` escapes `<`, `>`, `&` | Unit test |
| XSS in articles | Markdown becomes React elements, never HTML. Only https and internal links | Unit and browser tests |
| Broken access control | Every studio route checks token and role on the server | 401, 403 and forged-token tests |
| One maker reaching another's claim | Ownership checked on every call | Service test |
| False ownership claim | Random code on the product's own site. Shared hosts such as github.com refused | Service tests |
| SSRF through supplied links | https only, all DNS answers must be public, address pinned, redirects re-checked | 26 address and URL cases |
| Prompt injection | Sources and questions are fenced as untrusted. The model has no tools, cannot publish, and a person approves | Design and unit test |
| Runaway AI spend | Limits reserved in a transaction before each call, plus circuit breaker and timeouts | Unit tests |
| Approved text swapped | Approval bound to a content hash | Service test |
| Lost updates | Version check inside a transaction | Concurrency test |
| Forged payment messages | Signature checked, and access still comes only from asking the provider | Signature tests for both providers |
| Same payment message twice | Each one is claimed once in a transaction | Replay test |
| Paying less than the price | Amount and currency compared with the order | Service test |
| Double refund | Amount reserved before sending, provider's idempotency key, unknown results locked | Concurrency and timeout tests |
| One person reading another's billing or tickets | Ownership checked on the server | Service tests |
| Staff doing more than their role | Permission checked for each action. Refunds and roles need a sign-in from the last 12 hours | Role tests |
| Scam links in posts | Warning page that never forwards by itself, reports, and appeals | Unit and browser tests |
| Dev login in production | Needs `next dev`, a flag and localhost | Tested on a production build |
| Faked votes, saves, reviews | Written by the server only. The vote and its count change together, with a daily limit per account | 100 people at once, 50 presses by one person |
| Flooding the database to run up the bill | Daily limits per account, daily caps per server, emergency stop in Operations → Developer | Flood tests |
| Slow or dead database | Time limits, a 20-second rest after 3 failures, last good copy | Whole site run with an unreachable database |
| Secrets in the browser | Server-only imports and variables | Client bundle searched |

## Remaining risks
1. **Until you deploy the new `firestore.rules`, votes can still be faked and `events` still accepts anyone's writes.** The rules have not been run in Google's emulator.
2. One person with several confirmed email addresses can still vote several times. Daily limits slow this down. Add Firebase App Check if you see it.
3. Rate limits are per server instance; daily limits per account are not. Add Vercel Firewall rules for `/api/questions` and `/api/e`.
4. No Content-Security-Policy yet. AdSense and Analytics need a tested allowlist.
5. Staff multi-factor sign-in is not enforced in code. Use Google accounts with 2-step verification.
6. A dispute shows in Operations but is answered in the provider's dashboard.
7. No outside penetration test has been done.

Report a vulnerability: see `/.well-known/security.txt`. If a key leaks: revoke it in the provider's console, replace it in Vercel, redeploy, then review Studio → Settings → Activity log.
