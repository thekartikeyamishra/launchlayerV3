# Tests

Run on 30 December 2026, on Linux with Node 22, from a clean copy of this release. No real accounts, people or money were used.

## Results
| # | What it proves | Before you start | Command | Expected | Result |
|---|---|---|---|---|---|
| 1 | Installs exactly, no known vulnerabilities | Node 20.9 or newer | `npm ci` then `npm audit` | 0 vulnerabilities | **Pass** |
| 2 | Lint, types, unit tests and build | Test 1 | `npm run verify` | No errors | **Pass.** 249 passed, 4 skipped (they need test 3) |
| 3 | The same code on a real Firestore client | A Firestore emulator on port 8099 | `$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8099"; npm test` | 253 passed | **Pass**, on an open-source emulator, not Google's |
| 4a | The v0.16 and v0.17 journeys: tour, check-up, Plus, stacks, sounds, 3D town, splash, film, 7 screen sizes | As test 4b | `python tests/e2e/growth.py` | 31 passed, 0 page errors | **Pass** |
| 4c | v0.18 and v0.19: a maker’s product from form to claim, honest votes, daily limits, emergency stop, the day-after question, results, change log, strange searches, account deletion, daily job | As test 4b | `python tests/e2e/failsafe.py` | 17 passed, 0 page errors | **Pass** |
| 4b | Payments, operations and support in a browser | `LOCAL_STUDIO=1`, empty `.localdata`, `npm run dev`, Python with Playwright, Chrome | `python tests/e2e/platform.py` | 24 passed, 0 page errors | **Pass** |
| 4d | v0.20: gaps, swiping, needs kept before joining, links, pictures, closing a gap, small screens, less movement | As test 4b | `python tests/e2e/demand.py` | 15 passed, 0 page errors | **Pass** |
| 5 | The v0.14 studio journeys in a browser | As test 4b | Script not shipped | Finishes | Passed on v0.15. Not repeated |
| 6 | What crawlers see on every public page | `npm run build`, `npm start` | `npm run seo:audit` | 0 errors | **Pass.** 181 pages, 37 warnings, 0 broken links. See SEO_AUDIT.md |
| 7 | Accessibility (WCAG 2.2 A and AA rules that a tool can check) | Built and dev servers | axe-core, script not shipped | 0 problems | **Pass.** 44 pages at two widths |
| 8 | Many visitors at once | As test 6 | `npm run load -- 100 10` | No failed requests | **Pass.** 100 people for 10 s: 311 requests a second, no failures. 200 people was run on v0.15 |
| 9 | Speed on a slow phone | As test 6 | Lighthouse 13.9 | Above 80 | **Pass.** 92 to 99 on five main pages. The 3D town scored 69 without a graphics chip |
| 9b | Guides already opened work with no connection | As test 6 | Open a tool page twice, switch off the network, reload | The page, or a friendly offline page | **Pass** |
| 10 | Backup and restore | Two test databases | `npm run backup`, `npm run backup:restore` | Identical data | Passed on v0.15, on the same emulator. I added its missing list calls for this test, so repeat it on a real test project |
| 11 | Plan setup creates plans our price check accepts | None | Part of `npm test` | Prices match | **Pass**, against a pretend provider |
| 12 | Private and local-only pages on a production build | As test 6 | Open `/billing/simulate`, `/api/ops/money` | 404, then 401 or 503 | **Pass** |

## Edge and worst cases covered
Wrong prices, negative and huge numbers, 29 to 31 January renewals, leap-year renewals, names with commas and Hindi, formulas in spreadsheets, damaged files, script in a share link, tools that left the directory, two people refunding at once, the same payment message twice, a payment in the wrong amount, a lost answer from the provider, a changed answer to “did it work?”, joining the same Circle twice, deleting an account twice, a phone with no 3D, no connection, blocked storage, 320 px screens, and a phone on its side.

## v0.17: does the film slow the site?
Home page, seven runs each on a slow-phone setting.

| | Without the film | With the film |
|---|---|---|
| Speed score, middle result | 97.5 (6 valid runs) | 98 |
| JavaScript | 162 kB | 163 kB |
| Accessibility, best practices, SEO | 100, 100, 100 | 100, 100, 100 |
| Page movement while loading | 0 | 0 |

Also passed: no video request before play, plays to the end, captions, keyboard focus, no JavaScript, missing film file, 320 px screens. The database tests, load test and Lighthouse on other pages were not repeated for v0.17: that code did not change.

## v0.20: Firebase hosting and the demand board
| What | Result |
|---|---|
| Google's adapter (`@apphosting/adapter-nextjs` 14.0.22) builds the site | Pass |
| The built bundle starts, with public pages marked for Google's network and private ones not | Pass |
| Speed on a slow phone, 7 runs each | Home 99 to 100. Demand board 96 to 99. A request page 92 to 95 |
| 30 people being first at the same moment | One request, 30 votes (in memory) |
| Signed-in screens | Looked at with a temporary stand-in account, which is not in the code |

**Not tested:** a real App Hosting backend, the domain, Cloud Scheduler, the server identity against your real database, and sharing from real phones.

## v0.19: the maker film and the form
| | v0.18 | v0.19 |
|---|---|---|
| Home speed score on a slow phone, 7 runs | 99 to 100 | 96 to 100, middle 99 |
| Home JavaScript | 164 kB | 165 kB |
| `/submit` speed score, 7 runs | Not measured | 91 to 98, middle 97 |
| Video bytes before play | 0 | 0 |

Also passed: plays to the end and offers the next step, switching films, captions, no JavaScript, filling in the form signed out and finding it again, two editors approving at once (in memory), a name that is already taken, the same website twice, two apps in one app store. **Not tested:** the last step with a real new account, because Firebase sign-in is not reachable from here. Do it once on the preview: fill in the form, join, send, approve in Admin, and look for the notification.

## v0.18: stress and bad days
| Situation | Result |
|---|---|
| 200 people at once, 15 s, one server process | 334 requests a second, 0 failures, typical 0.5 s |
| 500 people at once, 20 s | 351 a second, 0 failures, typical 1.3 s, 534 MB memory |
| 200 at once with the database unreachable | 265 a second, 0 failed pages |
| Building the site with the database unreachable | Works |
| Sending a form with the database unreachable | First answer after 8 s, then at once, with a clear message |
| 100 people voting at the same moment; one person pressing 50 times | 100 votes; 1 vote (in memory) |
| Search: 153 real questions; 40 it was not prepared for | 99% right first; 80% first and 90% in the first three |
| Home page speed, 7 runs | 99 to 100 (98 before) |

The load generator ran on the same 2-core machine as the site, so production will differ. Vercel adds servers by itself.

## Not run
| What | Why | Do this |
|---|---|---|
| Real Razorpay and PayPal, even in test mode | Not reachable from here, and no keys | PAYMENTS.md, step 4 |
| Firebase sign-in, sign-up and account deletion | Not reachable | On the preview, with a throwaway account |
| **The new `firestore.rules`** | Google's emulator could not be downloaded | Steps in DEPLOYMENT.md, or `npx firebase emulators:start --only firestore`, then try the older pages |
| Google Web Risk | No key | Set the key, open `/leaving?u=http://testsafebrowsing.appspot.com/s/phishing.html`, expect "reported as dangerous" |
| GitHub Actions | Needs your repository | Push a branch |
| Icons, splash, sounds and 3D on real phones | Not available | Install the site on one Android phone and one iPhone |
| A real digest email | No Resend account | `/api/cron/digest?dry=1` first |
| Screen readers, Safari, Firefox | Not available | Try the main journeys once each |
| Attack testing by an outsider | Not available | Before handling real volume |
| The Android app | Android tools could not be downloaded | PLAY_STORE.md |

## If a test fails
| Failure | Likely cause | Fix |
|---|---|---|
| Test 1 complains about the lock file | `pnpm-lock.yaml` is still there, or `package.json` was merged by hand | Delete it, then `npm install` |
| Test 2 fails in the build with a path conflict | `public/llms.txt` still exists | `git rm public/llms.txt` |
| Test 4 stops at the first billing step | `.localdata` holds an older run | Delete `.localdata`, restart `npm run dev` |
| Test 6 says a canonical is wrong | `NEXT_PUBLIC_SITE_URL` was missing when building | Set it and build again |
| Test 8 shows 429 | The API limits one address | Expected if you changed the script to use one address |
