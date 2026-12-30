# Tests

Run on 29 December 2026, on Linux with Node 22, from a clean copy of this release. No real accounts, people or money were used.

## Results
| # | What it proves | Before you start | Command | Expected | Result |
|---|---|---|---|---|---|
| 1 | Installs exactly, no known vulnerabilities | Node 20.9 or newer | `npm ci` then `npm audit` | 0 vulnerabilities | **Pass** |
| 2 | Lint, types, unit tests and build | Test 1 | `npm run verify` | No errors | **Pass.** 173 passed, 3 skipped (they need test 3) |
| 3 | The same code on a real Firestore client | A Firestore emulator on port 8099 | `$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8099"; npm test` | 176 passed | **Pass**, on an open-source emulator, not Google's |
| 4 | The new journeys in a browser | `LOCAL_STUDIO=1`, empty `.localdata`, `npm run dev`, Python with Playwright, Chrome | `python tests/e2e/platform.py` | 24 passed, 0 page errors | **Pass** |
| 5 | The v0.14 studio journeys in a browser | As test 4 | Script not shipped | Finishes | **Pass** |
| 6 | What crawlers see on every public page | `npm run build`, `npm start` | `npm run seo:audit` | 0 errors | **Pass.** 174 pages, 37 warnings, 0 broken links. See SEO_AUDIT.md |
| 7 | Accessibility (WCAG 2.2 A and AA rules that a tool can check) | Built and dev servers | axe-core, script not shipped | 0 problems | **Pass.** 26 pages at two widths |
| 8 | Many visitors at once | As test 6 | `npm run load -- 200 10` | No failed requests | **Pass.** 325 requests a second on one process |
| 9 | Speed on a slow phone | As test 6 | Lighthouse 13.9 | Above 80 | **Pass.** 83 to 93 |
| 10 | Backup and restore | Two test databases | `npm run backup`, `npm run backup:restore` | Identical data | **Pass**, on the same emulator. I added its missing list calls for this test, so repeat it on a real test project |
| 11 | Plan setup creates plans our price check accepts | None | Part of `npm test` | Prices match | **Pass**, against a pretend provider |
| 12 | Private and local-only pages on a production build | As test 6 | Open `/billing/simulate`, `/api/ops/money` | 404, then 401 or 503 | **Pass** |

## Not run
| What | Why | Do this |
|---|---|---|
| Real Razorpay and PayPal, even in test mode | Not reachable from here, and no keys | PAYMENTS.md, step 4 |
| Firebase sign-in, sign-up and account deletion | Not reachable | On the preview, with a throwaway account |
| `firestore.rules` | Google's emulator could not be downloaded | `npx firebase emulators:start --only firestore`, then try the older pages |
| Google Web Risk | No key | Set the key, open `/leaving?u=http://testsafebrowsing.appspot.com/s/phishing.html`, expect "reported as dangerous" |
| GitHub Actions | Needs your repository | Push a branch |
| Screen readers, real phones, Safari, Firefox | Not available | Try the main journeys once each |
| Attack testing by an outsider | Not available | Before handling real volume |
| The Android app | Its code is not here | PLAY_STORE.md |

## If a test fails
| Failure | Likely cause | Fix |
|---|---|---|
| Test 1 complains about the lock file | `pnpm-lock.yaml` is still there, or `package.json` was merged by hand | Delete it, then `npm install` |
| Test 2 fails in the build with a path conflict | `public/llms.txt` still exists | `git rm public/llms.txt` |
| Test 4 stops at the first billing step | `.localdata` holds an older run | Delete `.localdata`, restart `npm run dev` |
| Test 6 says a canonical is wrong | `NEXT_PUBLIC_SITE_URL` was missing when building | Set it and build again |
| Test 8 shows 429 | The API limits one address | Expected if you changed the script to use one address |
