# Updating the Android app

**No Android app has been built here:** the Android tools could not be downloaded. The icons, splash and settings below are ready for a Capacitor app that opens the website.

## Icons and splash
Everything in `mobile/android/res` is made from the same drawing as the website icon (`npm run icons` makes it again).

| You have | Do this |
|---|---|
| An Android project | Copy `mobile\android\res\*` over `android\app\src\main\res\`. In `AndroidManifest.xml` use `android:icon="@mipmap/ic_launcher"` and `android:roundIcon="@mipmap/ic_launcher_round"`. If `styles.xml` already has `AppTheme.NoActionBarLaunch`, delete that one |
| No Android project yet | Follow “New app” |
| Store pages | `mobile/store/play-icon-512.png`, `app-store-icon-1024.png` |

### New app
You need Android Studio. In a folder **next to** this one:
```powershell
mkdir launchlayer-android; cd launchlayer-android; mkdir www
Set-Content www\index.html "<title>LaunchLayer</title>"
npm init -y
npm i @capacitor/core @capacitor/cli @capacitor/android
Copy-Item ..\launchlayer-new\mobile\capacitor.config.json .
npx cap add android
Copy-Item -Recurse -Force ..\launchlayer-new\mobile\android\res\* android\app\src\main\res\
npx cap run android
```
Google can reject apps that only wrap a website. Add something that needs the app, such as notifications for renewals, before a public launch. Google sign-in also does not work inside a plain web view: use email sign-in there, or add a native Google sign-in plugin.

## What this release already does for the app
- When the page runs inside Capacitor, Billing hides every purchase button and says plans cannot be bought in the app.
- A signed-in subscriber still gets their plan in the app.

**Why:** Google Play requires its own billing for digital features sold inside an app. Google runs alternative-billing options, including for India, but they need enrolment and extra work. Selling on the website only is the simple, safe start. Do not add a "buy on our website" link in the app until you have read the current rule in Play Console.

## Release steps
1. Deploy the website and finish docs/CHECKLIST.md. Most changes reach the app with no new version.
2. Upload a new version only if the shell, icon, permissions or target Android version changed.
3. In `android/app/build.gradle`, raise `versionCode` by 1 and set `versionName "0.20.0"`. Check the target API level that Play Console asks for.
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
