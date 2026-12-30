# File changes: your `main` (45eecc3) to v0.16.0, then v0.17.0, v0.18.0, v0.19.0 and v0.20.0

33 created, 72 changed, 5 removed, plus 71 icon and splash images made by `npm run icons`.

## v0.20.0 on top of v0.19.0
| File | |
|---|---|
| `.env.example` | Changed |
| `.github/workflows/ci.yml` | Changed |
| `CHANGELOG.md` | Changed |
| `README.md` | Changed |
| `apphosting.yaml` | New |
| `docs/DEPLOYMENT.md` | Changed |
| `docs/FILE_CHANGES.md` | Changed |
| `docs/GROWTH.md` | Changed |
| `docs/KNOWN_LIMITATIONS.md` | Changed |
| `docs/PLAY_STORE.md` | Changed |
| `docs/PRODUCTION_READINESS.md` | Changed |
| `docs/SEO_AUDIT.md` | Changed |
| `docs/TESTING.md` | Changed |
| `firebase.json` | Changed |
| `firestore.rules` | Changed |
| `next.config.ts` | Changed |
| `package-lock.json` | Changed |
| `package.json` | Changed |
| `scripts/check-host.mjs` | New |
| `src/app/api/board/route.ts` | Changed |
| `src/app/api/cron/digest/route.ts` | Changed |
| `src/app/api/cron/publish/route.ts` | Changed |
| `src/app/api/health/route.ts` | Changed |
| `src/app/api/og/need/route.tsx` | New |
| `src/app/api/ops/[area]/route.ts` | Changed |
| `src/app/api/v1/demand/[id]/route.ts` | New |
| `src/app/demand/[id]/DetailClient.tsx` | Changed |
| `src/app/demand/[id]/page.tsx` | Changed |
| `src/app/demand/new/page.tsx` | Changed |
| `src/app/demand/page.tsx` | Changed |
| `src/app/globals.css` | Changed |
| `src/app/legal/privacy/page.tsx` | Changed |
| `src/app/opportunities/page.tsx` | Changed |
| `src/app/page.tsx` | Changed |
| `src/app/pulse/page.tsx` | Changed |
| `src/app/sign-in/page.tsx` | Changed |
| `src/app/tools/page.tsx` | Changed |
| `src/components/DemandBoard.tsx` | Changed |
| `src/components/DemandCard.tsx` | Changed |
| `src/components/GapDeck.tsx` | New |
| `src/components/HomeDemand.tsx` | Changed |
| `src/components/Lamps.tsx` | New |
| `src/components/NotificationsBell.tsx` | Changed |
| `src/components/ShareNeed.tsx` | New |
| `src/components/SharePost.tsx` | Removed |
| `src/components/ops/Overview.tsx` | Changed |
| `src/context/AuthContext.tsx` | Changed |
| `src/lib/analytics.ts` | Changed |
| `src/lib/db-core.ts` | Changed |
| `src/lib/db.ts` | Changed |
| `src/lib/demand-server.ts` | Changed |
| `src/lib/gaps.ts` | New |
| `src/lib/help-data.ts` | Changed |
| `src/lib/needs.ts` | New |
| `src/lib/public-api.ts` | Changed |
| `src/lib/server/board.ts` | Changed |
| `src/lib/server/deck.ts` | New |
| `src/lib/server/demand-read.ts` | New |
| `src/lib/server/firebase-admin.ts` | Changed |
| `src/lib/server/ops.ts` | Changed |
| `src/lib/types.ts` | Changed |
| `tests/demand.test.ts` | New |
| `tests/e2e/demand.py` | New |
| `tests/failsafe.test.ts` | Changed |
| `tests/firestore-live.test.ts` | Changed |

## v0.19.0 on top of v0.18.0
| File | |
|---|---|
| `CHANGELOG.md` | Changed |
| `README.md` | Changed |
| `docs/DEPLOYMENT.md` | Changed |
| `docs/FILE_CHANGES.md` | Changed |
| `docs/LAUNCH_FILM.md` | Changed |
| `docs/PLAY_STORE.md` | Changed |
| `docs/PRODUCTION_READINESS.md` | Changed |
| `docs/SEO_AUDIT.md` | Changed |
| `firestore.rules` | Changed |
| `package-lock.json` | Changed |
| `package.json` | Changed |
| `public/video/makers-v1-home-1600.webp` | New |
| `public/video/makers-v1-home-480.webp` | New |
| `public/video/makers-v1-home-960.webp` | New |
| `public/video/makers-v1.av1.mp4` | New |
| `public/video/makers-v1.en.vtt` | New |
| `public/video/makers-v1.jpg` | New |
| `public/video/makers-v1.mp4` | New |
| `src/app/api/submissions/route.ts` | New |
| `src/app/sign-in/page.tsx` | Changed |
| `src/app/sitemap.ts` | Changed |
| `src/app/submit/page.tsx` | Changed |
| `src/app/tools/[slug]/page.tsx` | Changed |
| `src/app/watch/makers/page.tsx` | New |
| `src/app/watch/page.tsx` | Changed |
| `src/components/AdminSubmissions.tsx` | Changed |
| `src/components/FilmPage.tsx` | New |
| `src/components/Footer.tsx` | Changed |
| `src/components/LaunchFilm.tsx` | Changed |
| `src/components/MakerPanel.tsx` | Changed |
| `src/components/NotificationsBell.tsx` | Changed |
| `src/components/SubmitToolForm.tsx` | Changed |
| `src/components/studio/client.tsx` | Changed |
| `src/lib/analytics.ts` | Changed |
| `src/lib/db-core.ts` | Changed |
| `src/lib/db.ts` | Changed |
| `src/lib/directory-types.ts` | Changed |
| `src/lib/directory.ts` | Changed |
| `src/lib/film.ts` | Changed |
| `src/lib/help-data.ts` | Changed |
| `src/lib/public-api.ts` | Changed |
| `src/lib/schemas.ts` | Changed |
| `src/lib/server/claims-service.ts` | Changed |
| `src/lib/server/submissions.ts` | New |
| `src/lib/types.ts` | Changed |
| `src/lib/useDraft.ts` | Changed |
| `tests/e2e/failsafe.py` | Changed |
| `tests/e2e/growth.py` | Changed |
| `tests/failsafe.test.ts` | Changed |

## v0.18.0 on top of v0.17.0

| File | | Why |
|---|---|---|
| `.env.example` | Changed |  |
| `CHANGELOG.md` | Changed |  |
| `README.md` | Changed |  |
| `firestore.rules` | Changed | Browsers may no longer write counts, posts or events |
| `package-lock.json` | Changed |  |
| `package.json` | Changed |  |
| `src/app/about/page.tsx` | Changed |  |
| `src/app/account/page.tsx` | Changed |  |
| `src/app/api/board/route.ts` | New |  |
| `src/app/api/community/route.ts` | Changed |  |
| `src/app/api/cron/digest/route.ts` | Changed |  |
| `src/app/api/cron/publish/route.ts` | Changed |  |
| `src/app/api/e/route.ts` | New |  |
| `src/app/api/health/route.ts` | Changed |  |
| `src/app/api/mcp/route.ts` | Changed |  |
| `src/app/api/me/route.ts` | Changed |  |
| `src/app/api/ops/[area]/route.ts` | Changed |  |
| `src/app/api/v1/demand/pool/route.ts` | Changed |  |
| `src/app/api/v1/demand/stats/route.ts` | Changed |  |
| `src/app/badge/[slug]/route.ts` | Changed |  |
| `src/app/changes/page.tsx` | New |  |
| `src/app/demand/[id]/DetailClient.tsx` | Changed |  |
| `src/app/demand/new/page.tsx` | Changed |  |
| `src/app/demand/page.tsx` | Changed |  |
| `src/app/editorial-policy/page.tsx` | Changed |  |
| `src/app/layout.tsx` | Changed |  |
| `src/app/legal/privacy/page.tsx` | Changed |  |
| `src/app/llms.txt/route.ts` | Changed |  |
| `src/app/saved/page.tsx` | Changed |  |
| `src/app/sitemap.ts` | Changed |  |
| `src/app/tasks/[slug]/page.tsx` | Changed |  |
| `src/app/tools/[slug]/page.tsx` | Changed |  |
| `src/components/AdminOverview.tsx` | Changed |  |
| `src/components/BadgeEmbed.tsx` | Changed |  |
| `src/components/CheckBack.tsx` | New |  |
| `src/components/CheckBackCard.tsx` | New |  |
| `src/components/DailyVisit.tsx` | Changed |  |
| `src/components/Footer.tsx` | Changed |  |
| `src/components/QuickPick.tsx` | Changed |  |
| `src/components/ReportButton.tsx` | Changed |  |
| `src/components/SubmitToolForm.tsx` | Changed |  |
| `src/components/ToolActions.tsx` | Changed |  |
| `src/components/ToolReviews.tsx` | Changed |  |
| `src/components/ops/Money.tsx` | Changed |  |
| `src/components/ops/Overview.tsx` | Changed |  |
| `src/lib/analytics.ts` | Changed |  |
| `src/lib/check-back-send.ts` | New |  |
| `src/lib/check-back.ts` | New | Day-after question |
| `src/lib/community-client.ts` | Changed |  |
| `src/lib/db-core.ts` | Changed |  |
| `src/lib/db.ts` | Changed |  |
| `src/lib/demand-server.ts` | Changed |  |
| `src/lib/device-saves.ts` | Changed |  |
| `src/lib/directory.ts` | Changed | Search: phrases, typos, crash fix |
| `src/lib/help-data.ts` | Changed |  |
| `src/lib/public-api.ts` | Changed |  |
| `src/lib/rest-guard.ts` | New | Outage pause for public pages |
| `src/lib/server/activity.ts` | Changed |  |
| `src/lib/server/ai/budget.ts` | Changed |  |
| `src/lib/server/ai/editorial.ts` | Changed |  |
| `src/lib/server/ai/provider.ts` | Changed |  |
| `src/lib/server/api.ts` | Changed |  |
| `src/lib/server/billing/service.ts` | Changed | Fair payment check, checkout limit |
| `src/lib/server/board.ts` | New | All public contributions |
| `src/lib/server/claims-service.ts` | Changed |  |
| `src/lib/server/community.ts` | Changed |  |
| `src/lib/server/flags.ts` | Changed |  |
| `src/lib/server/guard.ts` | New | Slow or dead database |
| `src/lib/server/memo.ts` | New | Shared reads |
| `src/lib/server/ops.ts` | Changed |  |
| `src/lib/server/published.ts` | Changed |  |
| `src/lib/server/quota.ts` | New | Daily limits |
| `src/lib/server/store.ts` | Changed |  |
| `src/lib/server/watch.ts` | New | Daily site check |
| `src/lib/site.ts` | Changed |  |
| `src/lib/stacks-server.ts` | Changed |  |
| `src/lib/watch.ts` | New | Change record |
| `tests/billing.test.ts` | Changed |  |
| `tests/cost.test.ts` | New |  |
| `tests/e2e/failsafe.py` | New |  |
| `tests/failsafe.test.ts` | New |  |
| `tests/firestore-live.test.ts` | Changed |  |
| `tests/growth.test.ts` | Changed |  |
| `tests/platform.test.ts` | Changed |  |
| `tests/search-quality.test.ts` | New |  |
| `tests/services.test.ts` | Changed |  |

## v0.17.0 on top of v0.16.0

| File | Why |
|---|---|
| `src/lib/film.ts` | Film files, length and words in one place |
| `src/components/LaunchFilm.tsx` | Film on the home page, loads on play |
| `src/app/watch/page.tsx` | Film page with captions and words |
| `public/video/*` | Film in two formats, captions, pictures |
| `src/app/page.tsx`, `src/components/Footer.tsx` | Show and link the film |
| `src/app/sitemap.ts` | Video details |
| `src/lib/analytics.ts` | Two events |
| `next.config.ts` | Keep film files in the browser |
| `tests/e2e/growth.py` | Four film tests |

## Created

| File | Why |
|---|---|
| `docs/GROWTH.md` | Growth plan and measures |
| `mobile/android/res/values/launchlayer.xml` | Android splash |
| `mobile/capacitor.config.json` | Android and iPhone app settings |
| `scripts/make-icons.mjs` | Draw every icon and splash image from one source: web, iPhone, iPad, Android, Windows, macOS |
| `src/app/api/ai-stack/route.ts` | Plus members' AI stack: saved to the account, as a calendar, or as a spreadsheet |
| `src/app/api/community/route.ts` | A signed-in person's stacks, circle, digest settings, reports and "did it work?" answers |
| `src/app/api/og/stack/route.tsx` | The preview picture for a shared stack |
| `src/app/checkup/page.tsx` | The stack check-up: what your AI tools cost, where they overlap, and free options |
| `src/app/lumi/page.tsx` | Meet Lumi |
| `src/app/my-stack/page.tsx` | The page a shared stack link opens |
| `src/app/world/page.tsx` | Lumi's town: explore kinds of AI tools by walking around |
| `src/components/CheckUp.tsx` | Build your AI stack and see the result change as you type |
| `src/components/LumiMoods.tsx` | Mood gallery |
| `src/components/Outcome.tsx` | "Did it work for you?" One tap, one answer per person |
| `src/components/PlusOffer.tsx` | The plan for people who use AI tools |
| `src/components/QuickPick.tsx` | One tap from opening the page to a useful answer |
| `src/components/SoundToggle.tsx` | Sound switch |
| `src/components/Splash.tsx` | The opening animation of the installed app |
| `src/components/SplashSound.tsx` | Splash jingle |
| `src/components/Tour.tsx` | Lumi shows a new visitor around in four steps |
| `src/components/world/LookPicker.tsx` | Character choices |
| `src/components/world/World.tsx` | Controls and signs around the 3D town |
| `src/components/world/scene.ts` | Lumi's town in 3D |
| `src/lib/ai-stack.ts` | The AI tools someone uses, what they cost, where they overlap, and free tools that do the same jobs |
| `src/lib/avatar.ts` | What your character in Lumi's town looks like |
| `src/lib/community-client.ts` | Browser side of the community features |
| `src/lib/device-saves.ts` | Saving works before signing up |
| `src/lib/server/community.ts` | Community Stacks, city Circles, digest settings and "did it work?" answers |
| `src/lib/sfx.ts` | Short, soft sounds made by the browser itself, so there are no audio files to download |
| `src/lib/shared-stack.ts` | Reads a shared link |
| `src/lib/stack-schema.ts` | What a community Stack must contain |
| `tests/e2e/growth.py` | New journeys |
| `tests/growth.test.ts` | New features |

## Changed

| File | Why |
|---|---|
| `.env.example` | Digest and ChatGPT settings |
| `AGENTS.md` | Rules for Lumi, 3D and sounds |
| `CHANGELOG.md` | This release |
| `README.md` | This release |
| `docs/CHECKLIST.md` | Updated for this release |
| `docs/DECISIONS.md` | Updated for this release |
| `docs/DEPLOYMENT.md` | Updated for this release |
| `docs/KNOWN_LIMITATIONS.md` | Updated for this release |
| `docs/PAYMENTS.md` | Updated for this release |
| `docs/PLAY_STORE.md` | Updated for this release |
| `docs/PRIVACY.md` | Updated for this release |
| `docs/PRODUCTION_READINESS.md` | Updated for this release |
| `docs/SEO_AUDIT.md` | Every public page |
| `docs/TESTING.md` | Updated for this release |
| `docs/UNIT_ECONOMICS.md` | Updated for this release |
| `package-lock.json` | Matches package.json |
| `package.json` | Version, 3D library, icon command, security override |
| `public/manifest.webmanifest` | New icons, colour and shortcuts |
| `public/offline.html` | New look |
| `public/sw.js` | Offline reading |
| `src/app/account/page.tsx` | Digest settings, fuller export |
| `src/app/api/billing/route.ts` | Plus |
| `src/app/api/cron/digest/route.ts` | Shared database connection |
| `src/app/api/digest/unsubscribe/route.ts` | Shared database connection |
| `src/app/api/mcp/route.ts` | Two new tools |
| `src/app/api/me/route.ts` | Plus, full clean-up on deletion |
| `src/app/community/page.tsx` | Safe structured data |
| `src/app/globals.css` | Lumi and splash animation |
| `src/app/layout.tsx` | Splash, icons, iPhone screens |
| `src/app/legal/privacy/page.tsx` | Stack, community, digest |
| `src/app/legal/refund/page.tsx` | 7 days for Plus |
| `src/app/llms.txt/route.ts` | New pages |
| `src/app/page.tsx` | One-tap answers and tour |
| `src/app/pricing/page.tsx` | Plus, six doubts |
| `src/app/robots.ts` | Keep private addresses out |
| `src/app/saved/page.tsx` | Tools saved on the device |
| `src/app/sign-in/page.tsx` | Sign-up first, safer redirects, kept saves |
| `src/app/sitemap.ts` | New pages |
| `src/app/stacks/[id]/page.tsx` | Safe structured data, share image |
| `src/app/stacks/page.tsx` | Safe structured data |
| `src/app/tools/[slug]/page.tsx` | Did it work, community stacks |
| `src/components/AdminStacks.tsx` | Connected to the rebuilt functions |
| `src/components/Assistant.tsx` | New moods and sounds |
| `src/components/BillingPanel.tsx` | Plus |
| `src/components/CircleJoin.tsx` | Connected to the rebuilt functions |
| `src/components/DailyVisit.tsx` | Move saves to the account |
| `src/components/DigestSettings.tsx` | Connected to the rebuilt functions |
| `src/components/Footer.tsx` | New links, sound switch |
| `src/components/Header.tsx` | Logo, menu, Join free |
| `src/components/HelpfulButton.tsx` | Connected to the rebuilt functions |
| `src/components/LumiFace.tsx` | Redrawn, 20 moods |
| `src/components/ReportButton.tsx` | Stack reports |
| `src/components/SearchBox.tsx` | Shorter hint |
| `src/components/StackForm.tsx` | Connected to the rebuilt functions |
| `src/components/ToolActions.tsx` | Save without an account |
| `src/components/ops/Money.tsx` | End Plus when refunding |
| `src/components/ops/Ops.tsx` | Stacks section |
| `src/components/ops/Small.tsx` | Reported stacks |
| `src/lib/admin-server.ts` | One database connection |
| `src/lib/analytics.ts` | New event names |
| `src/lib/billing/logic.ts` | Who has Plus |
| `src/lib/billing/plans.ts` | Plus |
| `src/lib/help-data.ts` | New answers |
| `src/lib/public-api.ts` | Stack check, stacks, people's answers |
| `src/lib/server/billing/service.ts` | Plus purchases |
| `src/lib/server/flags.ts` | Two new switches |
| `src/lib/server/ops.ts` | Take down stacks |
| `src/lib/stacks-server.ts` | Reads through the server |
| `src/lib/types.ts` | Stack reports |
| `tests/e2e/platform.py` | Matches the new home page |
| `tests/platform.test.ts` | New wording |
| `vercel.json` | Daily digest job |

## Removed

| File | Why |
|---|---|
| `next-env.d.ts` | Made by the build, does not belong in Git |
| `pnpm-lock.yaml` | Makes Vercel use the wrong package manager |
| `public/llms.txt` | Clashes with the page of the same name |
| `src/components/AdminTeam.tsx` | Replaced by Operations → Team |
| `tsconfig.tsbuildinfo` | Made by the build, does not belong in Git |
