# The two films

| Film | For | Length | Page | Files |
|---|---|---|---|---|
| “You built it. One visitor. It was you.” | People who made an app, website, AI tool or system | 53 s | `/watch/makers` | `makers-v1` |
| “40 tabs. 0 slides.” | People looking for a tool | 48 s | `/watch` | `launch-v1` |

Which one to post: the first on LinkedIn, X, Product Hunt and Indie Hackers. The second anywhere else.

# Film for makers

**The idea:** a visitor counter. It says 1, and the 1 is you. At the end it says 2.

| Seconds | What happens | What the maker should feel |
|---|---|---|
| 0–5.5 | “It’s live!” Confetti. One visitor. You | Laughs, because it is true |
| 5.5–10.5 | Post, post, post. Gone | “I am tired of this” |
| 10.5–15.5 | Nobody types your name yet. They type the job | The one new idea |
| 15.5–21 | Real search, real results page. There you are | “I want that” |
| 21–26.5 | App, website, AI tool. The real form. Free. A person reads it | “That is easy” |
| 26.5–39 | Requests to answer, a badge with real answers, who looked and who clicked | “This keeps being useful” |
| 39–44.5 | We can’t promise customers. We can promise a fair place | Trust |
| 44.5–53 | List it free. The counter turns to 2 | Goes to the form |

**What is real:** the search, results, form, request cards, badge and figures page were filmed from this code. “Your app”, the requests, the answers (6 of 8) and the figures (62 views, 17 visits) are made-up examples and are labelled as examples on screen. The film promises no visitors or customers. Before you use it in paid ads, check that a person really does read each submission: the film says so.

**On the website:** the choice on the home page, below the form on `/submit` (never above it), and its own page. When it ends, the button goes to the form. Events: `film.played.v1`, `film.finished.v1`, `film.cta_clicked.v1`, `tool.submit_join.v1`, `tool.submitted.v1`. Compare the last two: that is where people who filled in the form give up at sign-in.

After play it uses 3.7 MB, or 6.1 MB in older browsers.

# Film for people looking for a tool

48.5 seconds. 16:9 for the website and YouTube, 9:16 for Reels, Shorts and stories. The 9:16 film has its own layout and burnt-in captions.

## The idea
*Forty tabs, no slides.* A person wants to make one presentation at 1 a.m. and ends up reading lists of AI tools. The film ends with slide 1 finished.

| Seconds | What happens | What the viewer should feel |
|---|---|---|
| 0–4 | A clock, 1:07 a.m. One search | Curious |
| 4–8 | 1 tab becomes 40. Zero slides | “That is me” |
| 8–13.5 | Four number ones. Card needed. All the same | Annoyed |
| 13.5–15.5 | Silence. Two eyes in the dark | What now? |
| 15.5–17.5 | Lumi’s light goes on | Relief |
| 17.5–25 | Type the job, get 5 tools, see the good and the bad | “Oh, that is easy” |
| 25–28.5 | Paying twice? | Useful at once |
| 28.5–31.5 | #1 is not for sale | Trust |
| 31.5–34.5 | Lumi’s town | Fun |
| 34.5–41.5 | One answer lights a window, then a whole city | My time helps others too |
| 41.5–48.5 | launchlayer.me, and slide 1 is done | Go and try it |

## What is real
- Every product screen was filmed from this code. Prices in the check-up are examples, and the film says so.
- No user numbers, reviews or promised results. The city shows the idea, not a count.
- The narrator is a computer voice (Kokoro, Apache 2.0 licence). Music and sounds were made for this film, so no music licence is needed.
- YouTube, Instagram and TikTok may ask you to mark AI-made content. Answer truthfully about the voice.
- ChatGPT, Claude, Gamma, Beautiful.ai, Canva, Microsoft Copilot and Napkin AI appear as listings. Ad networks can object to other companies' names in paid ads. Posting it yourself is a smaller risk. This is not legal advice.

## On the website
| Where | What loads before play |
|---|---|
| Home, after the first section | One picture, 5 to 18 kB, only when it is near the screen |
| `/watch` | One picture, 82 kB. Has captions and the full words |

After play: 3.5 MB in browsers that support AV1, 6.3 MB in others.

**Cost:** Vercel counts this traffic. 1,000 full plays are about 3.5 to 6.3 GB. If the film takes off, put it on YouTube or a video host and change the addresses in `src/lib/film.ts`.

**New version of the film:** add files named `launch-v2…` or `makers-v2…` in `public/video`, then change `src/lib/film.ts`. Never replace a file under the same name: browsers keep it for a year.

**Remove it:** delete `<LaunchFilm />` from `src/app/page.tsx` and `src/app/submit/page.tsx`.

## Is it working?
Events: `film.played.v1`, `film.finished.v1`. If fewer than 1 in 3 people who start it finish it, the opening or the length is wrong. Test a shorter cut before making a new film.
