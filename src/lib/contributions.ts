// File: src/lib/contributions.ts
// Purpose: A plain record of what someone has contributed, with every point explained. It is
// visible to that person and to staff. It never changes rankings and is not a judgement of anyone.

export interface Signals { emailVerified: boolean; productsVerified: number; reviews: number; demandPosts: number; votesReceived: number; activeWeeks: number; suspended: boolean }
export interface Contribution { score: number; level: string; parts: Array<{ label: string; points: number; max: number; how: string }>; milestones: Array<{ label: string; done: boolean }>; underReview: boolean }

const cap = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n)));

export function contribution(s: Signals): Contribution {
  // Each part has a ceiling, so no single activity can be repeated into a high score.
  const parts = [
    { label: "Verified email", points: s.emailVerified ? 10 : 0, max: 10, how: "Confirm your email address" },
    { label: "Verified product", points: s.productsVerified > 0 ? 20 : 0, max: 20, how: "Prove you make a listed product" },
    { label: "Reviews from real use", points: cap(s.reviews * 6, 30), max: 30, how: "6 points for each review, up to 5" },
    { label: "Requests others also want", points: cap(s.demandPosts * 2 + s.votesReceived, 25), max: 25, how: "2 points for each request, 1 for each vote it gets" },
    { label: "Coming back", points: cap(s.activeWeeks, 15), max: 15, how: "1 point for each week you visit. Weeks away cost nothing" },
  ];
  const score = parts.reduce((n, p) => n + p.points, 0);
  return {
    score, parts, underReview: s.suspended,
    level: score >= 70 ? "Pillar" : score >= 40 ? "Regular" : score >= 15 ? "Contributor" : "Newcomer",
    milestones: [
      { label: "First review", done: s.reviews >= 1 },
      { label: "First request", done: s.demandPosts >= 1 },
      { label: "10 people wanted what you asked for", done: s.votesReceived >= 10 },
      { label: "5 reviews", done: s.reviews >= 5 },
      { label: "Verified maker", done: s.productsVerified >= 1 },
    ],
  };
}
