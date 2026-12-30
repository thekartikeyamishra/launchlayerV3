// File: src/lib/film.ts
// Purpose: One place for the two films: files, length, words. The home page, /submit, /watch, the sitemap
// and the video data for search engines all read this. New film? Give the files a new number.

export interface Film {
  id: "made" | "find"; page: string; title: string; heading: string; intro: string; description: string;
  mp4: string; small: string; smallType: string; captions: string; poster: string; still: string; stillSet: string; alt: string;
  width: number; height: number; seconds: number; uploaded: string;
  /** Where the film sends people when it ends. */
  cta: { href: string; label: string; line: string }; words: string[]; small_print: string;
}
/** `small` is the same film at about half the size, for browsers that can play AV1. `still` has no words the play button could cover. */
const files = (n: string) => ({ mp4: `/video/${n}.mp4`, small: `/video/${n}.av1.mp4`, smallType: 'video/mp4; codecs="av01.0.08M.08, opus"', captions: `/video/${n}.en.vtt`, poster: `/video/${n}.jpg`, still: `/video/${n}-home-960.webp`, stillSet: [480, 960, 1600].map((w) => `/video/${n}-home-${w}.webp ${w}w`).join(", "), width: 1920, height: 1080, uploaded: "2026-12-30T00:00:00+05:30" });

export const FIND_FILM: Film = {
  ...files("launch-v1"), id: "find", page: "/watch", seconds: 48,
  title: "LaunchLayer: find the right AI for the job",
  heading: "40 tabs. 0 slides. Sound familiar?",
  intro: "A 48-second film about finding the right AI for one job.",
  description: "40 tabs, no slides. A 48-second film about finding the right AI tool for one job, spotting what you pay for twice, and a ranking nobody can buy.",
  alt: "Lumi, a small green robot, with the words LaunchLayer: find the right AI for the job",
  cta: { href: "/tools", label: "Find a tool for your job", line: "Free to search. No login." },
  words: [
    "It’s 1 a.m. You just wanted to make one presentation. Forty tabs later, you still haven’t started.",
    "Every list has a different number one. Every tool wants your card. And half of them do the same thing.",
    "So. We put a light on. This is LaunchLayer.",
    "Say the job, in your own words. You get a short, honest list. What each one’s good at, and what to watch out for.",
    "Already paying for a few? See where they overlap. And nobody, nobody, can buy the top spot.",
    "There’s even a little town. Because, why not?",
    "Tell people what worked, and what didn’t. Every honest answer saves someone else a night like yours.",
    "LaunchLayer. Free to search. No login. Now, about that presentation.",
  ],
  small_print: "Every product screen is real. The prices in the check-up are examples. The narrator is a computer voice. Other product names belong to their owners, who are not involved in this film.",
};

export const MADE_FILM: Film = {
  ...files("makers-v1"), id: "made", page: "/watch/makers", seconds: 53,
  title: "LaunchLayer for makers: you built it, now get found",
  heading: "You built it. One visitor. It was you.",
  intro: "A 53-second film for people who made an app, a website, an AI tool or a system.",
  description: "You built something and the only visitor was you. A 53-second film about listing it free on LaunchLayer, under the job it does, where people look for that job.",
  alt: "Lumi, a small green robot, with the words You built it. List it free.",
  cta: { href: "/submit", label: "List it free", line: "Fill in the form first. Join when you send it." },
  words: [
    "You built something. It’s live! One visitor! Oh… it was you.",
    "So you post about it. Again. And again. And the internet scrolls right past.",
    "Here’s the thing. Nobody is searching for your name yet. They’re searching for what they need done.",
    "On LaunchLayer, they type the job. And if your product does that job… there you are.",
    "An app. A website. An AI tool. List it free. A real person reads it.",
    "See what people are asking for, and answer with what you built.",
    "When it did the job, they can say so. And your badge shows it, on your own site.",
    "See how many people looked. And how many clicked.",
    "We can’t promise you customers. Nobody can. We can promise a fair place to be found.",
    "You did the hard part. Now list it, free, on LaunchLayer.",
    "Oh, look. This time… it wasn’t you.",
  ],
  small_print: "“Your app”, the requests, the answers and the figures in this film are examples, shown on real LaunchLayer screens. We do not promise visitors or customers. Replying to requests is for verified builders. The badge shows answers once five people have given one. The narrator is a computer voice. Other product names belong to their owners, who are not involved in this film.",
};
export const FILMS = [MADE_FILM, FIND_FILM];
