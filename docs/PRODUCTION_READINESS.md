# Production readiness

30 December 2026, v0.20.0. "Ready" means built and tested here. It does not mean proven with your live accounts, which could not be reached from the build environment.

**Verdict: ready for a preview deployment today. Launch without payments after docs/CHECKLIST.md passes. Turn payments on only after the test-mode run in docs/PAYMENTS.md.**

| Area | State | What is left |
|---|---|---|
| Public site, search, guides | Ready | Deploy (DEPLOYMENT.md). When last seen, the live site said `launchlayer.example.com` |
| Search visibility | Ready | 0 errors on 181 pages. Submit the sitemap. About 20 titles are still over 65 characters |
| Firebase hosting | Built with Google's own tool and run here | Create the backend, timers and domain, then `npm run host:check` |
| Demand board, gaps, links | Ready | Verify a few real builders by hand, or there is nobody to tell at ten |
| Operations dashboard | Ready | Try it with your real account |
| Stacks, Circles, digest | Rebuilt and tested here | See KNOWN_LIMITATIONS.md. Dry-run the digest before turning it on |
| Lumi, tour, check-up, 3D town | Ready | Try them on two real phones |
| Launch film | Ready | Watch it once on an iPhone and an Android phone |
| Support, link safety | Ready | Check Support daily: there are no emails yet |
| Payments | **Built, not proven live** | Test-mode run, tax advice, legal review |
| Accounts | Unchanged, plus safer deletion | Try sign-up and deletion on the preview |
| Ads | Code ready, no publisher ID on the live site | See below |
| Backups | Script tested on a local test database | Practise with a real test project |
| Votes, posts, saves, reviews | Moved to the server | Deploy the rules, then try each once |
| Daily check, change log | Ready | Needs CRON_SECRET. Look at Operations the next morning |
| Monitoring | Health address, error list, “Needs a look” box | Add an uptime monitor for `/api/health` |
| CI | Written, not yet run on GitHub | Push a branch and watch it |
| Android | Icons, splash and settings supplied, app not built | See PLAY_STORE.md |

## Must fix before relying on it
1. **Deploy the new `firestore.rules` after the site.** Until then votes can be faked and anyone can write to `events`. Steps in DEPLOYMENT.md.
2. **Your current `main` does not build.** This release repairs it. Changes you made to shared files in v0.7–v0.13 were overwritten and are not in GitHub. See DEPLOYMENT.md, step 1.

## Ads: what was found and what changed
| Finding | Action |
|---|---|
| The live site has no ad code, and `/ads.txt` could not be read. That alone explains zero income | Set `NEXT_PUBLIC_ADSENSE_CLIENT`, redeploy, then check Operations → Developer |
| Ads appear only after content, with a label and reserved space, and wait for the consent choice | Kept |
| No ad space on articles | Added after the article, before sources |
| Three thin pages (`/demand`, `/pulse`, `/opportunities`) | Real text added. They carry no ads |
| Members with Maker Pro | See no ads |
| Listings and guides are mostly short | Publish sourced articles and expand guides. This matters more than ad settings |
| Europe, UK and Switzerland | Turn on Google's certified consent message in AdSense before showing ads there |

Google decides approval. Nothing here can guarantee it.

## Speed
Measured on a test machine with Lighthouse's slow-phone settings. Your live numbers will differ.

| | v0.14 | v0.15 | v0.16 |
|---|---|---|---|
| Home, JavaScript for first view (compressed) | 355 kB | 155 kB | 162 kB |
| Home, everything downloaded | 568 KiB | 358 KiB | 336 KiB |
| Lighthouse performance, five main pages | 57 to 88 | 83 to 93 | 92 to 99 |
| Lighthouse accessibility and SEO | 98 to 100, not measured | 100, 100 | 100, 100 |

The 3D town scored 69, on a machine with no graphics chip. Its 3D code loads only on that page.

Load, measured on v0.15: one process on that machine: 50 people at once gave about 300 pages a second, typically 129 ms, with no errors. 200 at once typically took 578 ms, also with no errors. This does not test Firestore or Vercel.

## Asked for, and not built
| Item | Why |
|---|---|
| Chat, groups, direct messages, courses, events, rewards | This is a tools directory. Empty rooms would hurt it. Revisit at 500 weekly active members |
| Public trust score, punishments for inactivity | Your own brief rules out punishing breaks, and a public score is easy to game today |
| Ticket and receipt emails | Needs an email provider and a verified domain |
| Multi-factor screen for staff | Use 2-step verification on Google accounts for now |
| Lifetime value and forecasts | No customers yet. A number would be invented |
| Dark theme, Hindi interface | See docs/DECISIONS.md |

## Roll back
Vercel → Deployments → the previous one → Promote. New data is separate, so the older version ignores it. If plans have been sold, turn off `payments` first and keep this version's webhook running: an older version cannot process renewals.
