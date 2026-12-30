# Updating the Android app

**The app's code is not in this repository.** You have worked on it separately, so nothing here has been built or tested as an Android app. What follows fits an app that opens the website in a Capacitor shell. If yours works differently, tell the next developer how.

## What this release already does for the app
- When the page runs inside Capacitor, Billing hides every purchase button and says plans cannot be bought in the app.
- A signed-in subscriber still gets their plan in the app.

**Why:** Google Play requires its own billing for digital features sold inside an app. Google runs alternative-billing options, including for India, but they need enrolment and extra work. Selling on the website only is the simple, safe start. Do not add a "buy on our website" link in the app until you have read the current rule in Play Console.

## Release steps
1. Deploy the website and finish docs/CHECKLIST.md. Most changes reach the app with no new version.
2. Upload a new version only if the shell, icon, permissions or target Android version changed.
3. In `android/app/build.gradle`, raise `versionCode` by 1 and set `versionName "0.15.0"`. Check the target API level that Play Console asks for.
4. Build a signed bundle:
```powershell
npx cap sync android
cd android
.\gradlew bundleRelease
```
   The file is `android/app/build/outputs/bundle/release/app-release.aab`. Use the **same** upload key as before. Keep the key and its password outside Git.
5. Play Console → Testing → **Internal testing** → upload. Install from the test link on a real phone.
6. Check: sign in, search, open a tool, save it, open Billing (no buy button), open a link from a demand post, go offline and back, rotate, and use the back button.
7. Production → roll out to 20%. Watch crashes for two days, then go to 100%.

## Play Console forms to review
| Form | What changed |
|---|---|
| Data safety | Support messages, purchase history and days of use are now stored |
| Account deletion | Account page → Delete my account. Use that web address |
| Ads | Declare ads if AdSense or AdMob shows inside the app. AdSense is meant for websites. Check the current rule before showing web ads in an app |
| Content rating | People can post. Declare it, and point to reporting |

## Release notes to paste
> Get three tool picks for your work each day. Contact support and follow our replies in one place. Links that people post now open with a safety check. Pages load faster.

## If it goes wrong
Pause the rollout in Play Console. Website problems are fixed on the website (docs/DEPLOYMENT.md, Rollback). An app version cannot be withdrawn from phones, so publish a fixed one with a higher `versionCode`.
