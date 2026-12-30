// File: src/lib/server/deck.ts
// Purpose: This week's five gaps with their real counts, for the home page and the board.
import "server-only";
import { fetchActivePosts, type PublicPost } from "@/lib/demand-server";
import { getAllTools } from "@/lib/directory";
import { weeklyGaps } from "@/lib/gaps";

export async function thisWeek(): Promise<{ gaps: Array<ReturnType<typeof weeklyGaps>[number] & { votes: number }>; posts: PublicPost[] }> {
  const [tools, posts] = await Promise.all([getAllTools(), fetchActivePosts(300)]);
  const votes = new Map(posts.map((p) => [p.id, p.voteCount]));
  return { gaps: weeklyGaps(tools).map((g) => ({ ...g, votes: votes.get(g.id) ?? 0 })), posts };
}
